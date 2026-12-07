const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8192;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function decodeTokenPart(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error("Invalid token");
  return Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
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
    if (claims.scope !== "vc:documento:cargar" ||
        typeof claims.sub !== "string" || !claims.sub.trim() ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= Date.now() / 1000 ||
        !Number.isSafeInteger(claims.empresaId) || claims.empresaId <= 0 ||
        !Number.isSafeInteger(claims.bitacoraId) || claims.bitacoraId <= 0 ||
        claims.tipoArchivo !== "Archivo de apoyo") return null;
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

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!env.VC_UPLOAD_ORIGIN || origin !== env.VC_UPLOAD_ORIGIN) return new Response(null, { status: 403 });
    const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store", Vary: "Origin" };
    const reply = (body, status) => Response.json(body, { status, headers });
    if (new URL(request.url).pathname !== "/api/documentos") return reply({ error: "Ruta desconocida." }, 404);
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
    if (typeof fileName !== "string" || fileName.length > 150 ||
        !/^[\p{L}\p{N} _().-]+\.(pdf|docx|xlsx|xls)$/iu.test(fileName) ||
        typeof requestId !== "string" || !/^[a-f\d-]{36}$/i.test(requestId) ||
        typeof contentBase64 !== "string" || !contentBase64 ||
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId, fileName, contentBase64, mentorId: claims.sub,
          empresaId: claims.empresaId, bitacoraId: claims.bitacoraId, tipoArchivo: claims.tipoArchivo,
        }),
      });
      const result = await upstream.json();
      if (![200, 201].includes(upstream.status) || result?.verified !== true ||
          result?.associated !== true || result.bitacoraId !== claims.bitacoraId ||
          typeof result.fileId !== "string" || !result.fileId) throw new Error();
      return reply({ ok: true, fileId: result.fileId }, 201);
    } catch {
      return reply({ error: "Microsoft no confirmó que el archivo quedó guardado y vinculado." }, 502);
    }
  },
};
