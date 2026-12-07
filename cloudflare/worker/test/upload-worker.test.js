import test from 'node:test';
import assert from 'node:assert/strict';
import uploadWorker from '../../carga-documental-worker.js';

const ORIGIN = 'https://eanfoundershub.github.io';
const SECRET = 'test-only-secret-with-at-least-thirty-two-bytes';
const COMPANY = 4;
const LIMIT = { limit: async () => ({ success: true }) };
const env = {
  VC_UPLOAD_ORIGIN: ORIGIN,
  VC_DOCUMENT_UPLOAD_FLOW_URL: 'https://flow.test/private',
  VC_UPLOAD_TOKEN_SECRET: SECRET,
};

function base64url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

async function token(overrides = {}) {
  const claims = {
    scope: 'vc:documento:cargar', sub: 'mentor-test-42',
    exp: Math.floor(Date.now() / 1000) + 300,
    empresaId: COMPANY, bitacoraId: 983,
    tipoArchivo: 'Archivo de apoyo', tipoAcompanamiento: 'Mentoría',
    ...overrides,
  };
  const body = base64url(Buffer.from(JSON.stringify(claims)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return `${body}.${base64url(new Uint8Array(signature))}`;
}

function request({ claims, body, method = 'POST', headers = {} } = {}) {
  return token(claims).then(bearer => new Request('https://upload.test/api/documentos', {
    method,
    headers: {
      Origin: ORIGIN,
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: method === 'POST' ? JSON.stringify(body ?? {
      requestId: 'a67ca0bf-21dc-476d-a717-7a73a1e63057',
      fileName: 'soporte.pdf', contentBase64: 'JVBERg==',
    }) : undefined,
  }));
}

function flowResponse(overrides = {}, status = 201) {
  return new Response(JSON.stringify({
    verified: true, associated: true, fileId: 'drive-file-123', filePath: '/VC_CARGAS/Construye Visión Circular/Mentoría/Bitácoras/2026-12-06 - Sesión 3 - 983/Archivos de apoyo/soporte.pdf',
    empresaId: COMPANY, bitacoraId: 983,
    tipoArchivo: 'Archivo de apoyo', tipoAcompanamiento: 'Mentoría', nombreHito: null,
    ...overrides,
  }), { status, headers: { 'Content-Type': 'application/json' } });
}

const originalFetch = globalThis.fetch;

test('emite 201 tras confirmar archivo definitivo y asociación de una bitácora', async () => {
  let sent;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, env.VC_DOCUMENT_UPLOAD_FLOW_URL);
    assert.equal(options.headers['Idempotency-Key'], 'a67ca0bf-21dc-476d-a717-7a73a1e63057');
    sent = JSON.parse(options.body);
    return flowResponse();
  };
  try {
    const res = await uploadWorker.fetch(await request(), env);
    assert.equal(res.status, 201);
    const result = await res.json();
    assert.equal(result.verified, true);
    assert.equal(result.associated, true);
    assert.equal(result.fileId, 'drive-file-123');
    assert.equal(result.bitacoraId, 983);
    assert.equal(sent.empresaId, COMPANY);
    assert.equal(sent.bitacoraId, 983);
  } finally { globalThis.fetch = originalFetch; }
});

test('admite entrega empresarial sin inventar BitacoraID y conserva 200 en reintento', async () => {
  const claims = {
    bitacoraId: null, tipoArchivo: 'Evidencia Hito 2',
    tipoAcompanamiento: 'Mentoría',
  };
  globalThis.fetch = async (_url, options) => {
    const sent = JSON.parse(options.body);
    assert.equal(sent.bitacoraId, null);
    assert.equal(sent.tipoArchivo, 'Evidencia Hito 2');
    return flowResponse({ bitacoraId: null, tipoArchivo: 'Evidencia Hito 2', tipoAcompanamiento: 'Mentoría' }, 200);
  };
  try {
    const res = await uploadWorker.fetch(await request({
      claims,
      body: { requestId: 'a67ca0bf-21dc-476d-a717-7a73a1e63057', fileName: 'hito-2.pdf', contentBase64: 'JVBERg==' },
    }), env);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).bitacoraId, null);
  } finally { globalThis.fetch = originalFetch; }
});

test('admite plan e hito personalizado de asesoría con modalidad y número correctos', async () => {
  for (const [tipoArchivo, nombreHito] of [
    ['Plan de Trabajo | Asesoría comercial', undefined],
    ['Evidencia Hito 1 | Asesoría comercial | Ventas B2B validadas', 'Ventas B2B validadas'],
  ]) {
    const claims = { bitacoraId: null, tipoArchivo, tipoAcompanamiento: 'Asesoría comercial', nombreHito };
    globalThis.fetch = async (_url, options) => {
      const sent = JSON.parse(options.body);
      return flowResponse({
        bitacoraId: null, tipoArchivo: sent.tipoArchivo,
        tipoAcompanamiento: sent.tipoAcompanamiento, nombreHito: sent.nombreHito,
      });
    };
    try {
      const res = await uploadWorker.fetch(await request({ claims }), env);
      assert.equal(res.status, 201);
    } finally { globalThis.fetch = originalFetch; }
  }
});

test('rechaza tokens sin asociación válida, modalidad coincidente o vida corta', async () => {
  for (const claims of [
    { bitacoraId: null },
    { bitacoraId: 983, tipoArchivo: 'Evidencia Hito 1', tipoAcompanamiento: 'Asesoría financiera' },
    { bitacoraId: null, tipoArchivo: 'Evidencia Hito 2 | Mentoría | Hito personalizado', tipoAcompanamiento: 'Mentoría', nombreHito: 'Hito personalizado' },
    { exp: Math.floor(Date.now() / 1000) + 3600 },
  ]) {
    const res = await uploadWorker.fetch(await request({ claims }), env);
    assert.equal(res.status, 401);
  }
});

test('rechaza origen, formato y ruta fuera del contrato', async () => {
  const good = await request();
  const wrongOrigin = new Request(good, { headers: { ...Object.fromEntries(good.headers), Origin: 'https://example.com' } });
  assert.equal((await uploadWorker.fetch(wrongOrigin, env)).status, 403);
  const wrongFile = await uploadWorker.fetch(await request({ body: {
    requestId: 'a67ca0bf-21dc-476d-a717-7a73a1e63057', fileName: '../otro.pdf', contentBase64: 'JVBERg==',
  } }), env);
  assert.equal(wrongFile.status, 400);
  const unknown = await uploadWorker.fetch(new Request('https://upload.test/otra-ruta', { headers: { Origin: ORIGIN } }), env);
  assert.equal(unknown.status, 404);
});

test('no confirma una asociación cuyo contexto no coincide con el token', async () => {
  globalThis.fetch = async () => flowResponse({ empresaId: COMPANY + 1 });
  try {
    const res = await uploadWorker.fetch(await request(), env);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error.includes('reintentar'), true);
  } finally { globalThis.fetch = originalFetch; }
});

test('rechaza solicitudes sin token, cuerpo malformado y solicitudes mayores al límite', async () => {
  const noAuth = await uploadWorker.fetch(new Request('https://upload.test/api/documentos', {
    method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: '{}',
  }), env);
  assert.equal(noAuth.status, 401);
  const oversized = new Request('https://upload.test/api/documentos', {
    method: 'POST', headers: { Origin: ORIGIN, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: ' '.repeat(11 * 1024 * 1024),
  });
  const tooLarge = await uploadWorker.fetch(oversized, env);
  assert.equal(tooLarge.status, 413);
});

