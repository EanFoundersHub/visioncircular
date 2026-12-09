const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8192;
const MODALITIES = new Set(["Mentoría", "Asesoría comercial", "Asesoría financiera"]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function positiveId(value) { return Number.isSafeInteger(value) && value > 0; }

function validDeliverable(value) {
  const { tipoArchivo, tipoAcompanamiento, bitacoraId, nombreHito } = value;
  if (!MODALITIES.has(tipoAcompanamiento)) return false;
  if (tipoArchivo === "Archivo de apoyo") return positiveId(bitacoraId) && !nombreHito;
  if (bitacoraId !== null) return false;
  if (["Línea Base", "Plan de Trabajo Individual", "Evidencia Hito 1", "Evidencia Hito 2", "Evidencia Hito 3", "Evidencia Hito 4"].includes(tipoArchivo)) {
    return tipoAcompanamiento === "Mentoría" && !nombreHito;
  }
  if ((tipoArchivo === "Plan de Trabajo | Asesoría comercial" && tipoAcompanamiento === "Asesoría comercial") ||
      (tipoArchivo === "Plan de Trabajo | Asesoría financiera" && tipoAcompanamiento === "Asesoría financiera")) return !nombreHito;
  const match = /^Evidencia Hito (\d+) \| (Mentoría|Asesoría comercial|Asesoría financiera) \| ([^|\r\n]{1,90})$/.exec(tipoArchivo);
  if (!match || match[2] !== tipoAcompanamiento || match[3].trim() !== nombreHito) return false;
  const ordinal = Number(match[1]);
  return Number.isSafeInteger(ordinal) && ordinal >= (tipoAcompanamiento === "Mentoría" ? 5 : 1) && ordinal <= 30;
}

async function readBody(request) {
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new RangeError();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(decoder.decode(bytes));
}

const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const fileNamePattern = /^[\p{L}\p{N} _().-]+\.(pdf|docx|xlsx|xls)$/iu;

function validFile(body) {
  return typeof body?.fileName === "string" && body.fileName.length <= 150 && !body.fileName.includes("..") &&
    fileNamePattern.test(body.fileName) && typeof body.requestId === "string" && uuidPattern.test(body.requestId) &&
    typeof body.contentBase64 === "string" && body.contentBase64.length > 0 && base64Pattern.test(body.contentBase64) &&
    body.contentBase64.length <= Math.ceil(MAX_FILE_BYTES / 3) * 4;
}

function validContext(body) {
  return positiveId(body?.empresaId) &&
    typeof body?.cargadoPor === "string" && body.cargadoPor.trim().length > 0 && body.cargadoPor.trim().length <= 120 &&
    validDeliverable(body);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!env.VC_UPLOAD_ORIGIN || origin !== env.VC_UPLOAD_ORIGIN) return new Response(null, { status: 403 });
    const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
    const reply = (body, status) => Response.json(body, { status, headers });
    if (new URL(request.url).pathname !== "/api/documentos") return reply({ error: "Ruta desconocida." }, 404);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type",
      } });
    }
    if (request.method !== "POST") return reply({ error: "Método no permitido." }, 405);
    if (!env.VC_DOCUMENT_UPLOAD_FLOW_URL) return reply({ error: "Carga sin configurar." }, 503);
    if (!request.body || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return reply({ error: "Formato de solicitud no permitido." }, 415);
    }

    let body;
    try { body = await readBody(request); }
    catch (error) { return reply({ error: "El documento supera el límite o la solicitud es inválida." }, error instanceof RangeError ? 413 : 400); }
    if (!validFile(body) || !validContext(body)) return reply({ error: "Nombre, formato o contexto inválido." }, 400);
    try {
      if (atob(body.contentBase64).length > MAX_FILE_BYTES) return reply({ error: "El archivo supera 8 MiB." }, 413);
    } catch { return reply({ error: "El contenido no es válido." }, 400); }

    const context = {
      requestId: body.requestId,
      empresaId: body.empresaId,
      bitacoraId: body.bitacoraId,
      tipoArchivo: body.tipoArchivo,
      tipoAcompanamiento: body.tipoAcompanamiento,
      nombreHito: body.nombreHito || null,
      cargadoPor: body.cargadoPor.trim(),
    };
    try {
      const destination = new URL(env.VC_DOCUMENT_UPLOAD_FLOW_URL.trim());
      if (destination.protocol !== "https:" || !destination.searchParams.has("sig")) {
        throw new Error("Invalid flow secret");
      }
      const upstream = await fetch(destination.href, {
        method: "POST", redirect: "manual",
        headers: { "Content-Type": "application/json", "Idempotency-Key": body.requestId },
        body: JSON.stringify({ ...context, fileName: body.fileName, contentBase64: body.contentBase64 }),
      });
      const result = await upstream.json();
      if (![200, 201].includes(upstream.status) || result?.verified !== true || result?.associated !== true ||
          result.requestId !== context.requestId || result.empresaId !== context.empresaId ||
          result.bitacoraId !== context.bitacoraId || result.tipoArchivo !== context.tipoArchivo ||
          result.tipoAcompanamiento !== context.tipoAcompanamiento || result.nombreHito !== context.nombreHito ||
          result.cargadoPor !== context.cargadoPor || typeof result.fileId !== "string" || !result.fileId ||
          typeof result.filePath !== "string" || !result.filePath ||
          typeof result.webUrl !== "string" || !/^https:\/\//i.test(result.webUrl)) throw new Error("Incomplete result");
      return reply({ ...context, verified: true, associated: true, fileName: body.fileName,
        fileId: result.fileId, filePath: result.filePath, webUrl: result.webUrl }, upstream.status);
    } catch {
      return reply({ error: "Microsoft no confirmó el archivo definitivo y su asociación. Puedes reintentar con la misma solicitud." }, 502);
    }
  },
};
