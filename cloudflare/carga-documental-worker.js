const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8192;
const TOKEN_SCOPE = "vc:documento:cargar";
const MODALITIES = new Set(["Mentoría", "Asesoría comercial", "Asesoría financiera"]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeTokenPart(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error("Invalid token");
  const value = part.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(value + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
}

function isPositiveId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function validDeliverable(claims) {
  const { tipoArchivo, tipoAcompanamiento, bitacoraId, nombreHito } = claims;
  if (!MODALITIES.has(tipoAcompanamiento)) return false;
  if (tipoArchivo === "Archivo de apoyo") return isPositiveId(bitacoraId) && !nombreHito;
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

async function authorize(header, secret) {
  if (!secret || !header?.startsWith("Bearer ") || header.length > 4096) return null;
  try {
    const parts = header.slice(7).split(".");
    if (parts.length !== 2) return null;
    const [body, signature] = parts;
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!await crypto.subtle.verify("HMAC", key, decodeTokenPart(signature), encoder.encode(body))) return null;
    const claims = JSON.parse(decoder.decode(decodeTokenPart(body)));
    const now = Math.floor(Date.now() / 1000);
    if (claims.scope !== TOKEN_SCOPE || typeof claims.sub !== "string" || !claims.sub.trim() ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= now || claims.exp > now + 15 * 60 ||
        !isPositiveId(claims.empresaId) || !validDeliverable(claims)) return null;
    return claims;
  } catch {
    return null;
  }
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
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(decoder.decode(bytes));
}

function validFileName(value) {
  return typeof value === "string" && value.length <= 150 && !value.includes("..") &&
    /^[\p{L}\p{N} _().-]+\.(pdf|docx|xlsx|xls)$/iu.test(value);
}

const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!env.VC_UPLOAD_ORIGIN || origin !== env.VC_UPLOAD_ORIGIN) return new Response(null, { status: 403 });
    const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
    const reply = (body, status) => Response.json(body, { status, headers });
    const url = new URL(request.url);
    if (url.pathname !== "/api/documentos") return reply({ error: "Ruta desconocida." }, 404);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Authorization, Content-Type",
      } });
    }
    if (request.method !== "POST") return reply({ error: "Método no permitido." }, 405);
    if (!env.VC_DOCUMENT_UPLOAD_FLOW_URL || !env.VC_UPLOAD_TOKEN_SECRET) return reply({ error: "Carga sin configurar." }, 503);
    const claims = await authorize(request.headers.get("Authorization"), env.VC_UPLOAD_TOKEN_SECRET);
    if (!claims) return reply({ error: "La sesión de carga no es válida." }, 401);
    if (!request.body || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return reply({ error: "Formato de solicitud no permitido." }, 415);
    }

    let body;
    try {
      body = await readBody(request);
    } catch (error) {
      return reply({ error: "El documento supera el límite o la solicitud es inválida." }, error instanceof RangeError ? 413 : 400);
    }
    const { fileName, contentBase64, requestId } = body ?? {};
    if (!validFileName(fileName) || typeof requestId !== "string" || !uuidPattern.test(requestId) ||
        typeof contentBase64 !== "string" || !contentBase64 || !base64Pattern.test(contentBase64) ||
        contentBase64.length > Math.ceil(MAX_FILE_BYTES / 3) * 4) {
      return reply({ error: "Nombre, formato o tamaño inválido." }, 400);
    }
    try {
      if (atob(contentBase64).length > MAX_FILE_BYTES) return reply({ error: "El archivo supera 8 MiB." }, 413);
    } catch {
      return reply({ error: "El contenido no es válido." }, 400);
    }

    try {
      const upstream = await fetch(env.VC_DOCUMENT_UPLOAD_FLOW_URL, {
        method: "POST", redirect: "error",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestId },
        body: JSON.stringify({
          requestId, fileName, contentBase64, mentorId: claims.sub,
          empresaId: claims.empresaId, bitacoraId: claims.bitacoraId,
          tipoArchivo: claims.tipoArchivo, tipoAcompanamiento: claims.tipoAcompanamiento,
          nombreHito: claims.nombreHito || null,
        }),
      });
      const result = await upstream.json();
      if (![200, 201].includes(upstream.status) || result?.verified !== true || result?.associated !== true ||
          result.empresaId !== claims.empresaId || result.bitacoraId !== (claims.bitacoraId ?? null) ||
          result.tipoArchivo !== claims.tipoArchivo || result.tipoAcompanamiento !== claims.tipoAcompanamiento ||
          (claims.nombreHito && result.nombreHito !== claims.nombreHito) ||
          typeof result.fileId !== "string" || !result.fileId || typeof result.filePath !== "string" || !result.filePath) {
        throw new Error("Association result mismatch");
      }
      return reply({
        ok: true, verified: true, associated: true, requestId,
        fileId: result.fileId, filePath: result.filePath,
        empresaId: claims.empresaId, bitacoraId: claims.bitacoraId ?? null,
        tipoArchivo: claims.tipoArchivo, tipoAcompanamiento: claims.tipoAcompanamiento,
        nombreHito: claims.nombreHito || null,
      }, upstream.status);
    } catch {
      return reply({ error: "Microsoft no confirmó el archivo definitivo y su asociación. Puedes reintentar con la misma solicitud." }, 502);
    }
  },
};

