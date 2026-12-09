import test from 'node:test';
import assert from 'node:assert/strict';
import uploadWorker from '../../carga-documental-worker.js';

const ORIGIN = 'https://eanfoundershub.github.io';
const env = {
  VC_UPLOAD_ORIGIN: ORIGIN,
  VC_DOCUMENT_UPLOAD_FLOW_URL: 'https://flow.test/private?sig=test-signature',
};
const requestId = 'a67ca0bf-21dc-476d-a717-7a73a1e63057';
const sessionContext = {
  requestId, fileName: 'soporte.pdf', contentBase64: 'JVBERg==',
  cargadoPor: 'Mentor de prueba', empresaId: 4, bitacoraId: 983,
  tipoArchivo: 'Archivo de apoyo', tipoAcompanamiento: 'Mentoría', nombreHito: null,
};
const originalFetch = globalThis.fetch;

function request({ body = sessionContext, method = 'POST', headers = {}, path = '/api/documentos' } = {}) {
  return new Request(`https://upload.test${path}`, {
    method,
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

function flowResponse(overrides = {}, status = 201) {
  return new Response(JSON.stringify({
    ...sessionContext, verified: true, associated: true,
    fileId: 'drive-file-123',
    filePath: '/VC_CARGAS/Construye Visión Circular/Mentoría/Bitácoras/2026-12-06 - Sesión 3 - 983/Archivos de apoyo/soporte.pdf',
    webUrl: 'https://universidadeaneduco-my.sharepoint.com/file/drive-file-123',
    ...overrides,
  }), { status, headers: { 'Content-Type': 'application/json' } });
}

test('emite 201 al confirmar archivo, asociación y trazabilidad de bitácora', async () => {
  let sent;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, env.VC_DOCUMENT_UPLOAD_FLOW_URL);
    assert.equal(options.headers['Idempotency-Key'], requestId);
    sent = JSON.parse(options.body);
    return flowResponse();
  };
  try {
    const res = await uploadWorker.fetch(request(), env);
    assert.equal(res.status, 201);
    const result = await res.json();
    assert.equal(result.verified, true);
    assert.equal(result.associated, true);
    assert.equal(result.fileId, 'drive-file-123');
    assert.equal(result.bitacoraId, 983);
    assert.equal(result.cargadoPor, 'Mentor de prueba');
    assert.equal(sent.empresaId, 4);
    assert.equal(sent.bitacoraId, 983);
  } finally { globalThis.fetch = originalFetch; }
});

test('admite entregables empresariales sin inventar BitacoraID y conserva 200 en reintento', async () => {
  const body = { ...sessionContext, fileName: 'hito-2.pdf', bitacoraId: null,
    tipoArchivo: 'Evidencia Hito 2', nombreHito: null };
  globalThis.fetch = async (_url, options) => {
    const sent = JSON.parse(options.body);
    assert.equal(sent.bitacoraId, null);
    return flowResponse({ ...body, fileName: undefined, ...JSON.parse(options.body) }, 200);
  };
  try {
    const res = await uploadWorker.fetch(request({ body }), env);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).bitacoraId, null);
  } finally { globalThis.fetch = originalFetch; }
});

test('admite planes e hitos personalizados de ambas modalidades de asesoría', async () => {
  const cases = [
    { tipoArchivo: 'Plan de Trabajo | Asesoría comercial', tipoAcompanamiento: 'Asesoría comercial', nombreHito: null },
    { tipoArchivo: 'Evidencia Hito 1 | Asesoría comercial | Ventas B2B validadas', tipoAcompanamiento: 'Asesoría comercial', nombreHito: 'Ventas B2B validadas' },
    { tipoArchivo: 'Plan de Trabajo | Asesoría financiera', tipoAcompanamiento: 'Asesoría financiera', nombreHito: null },
    { tipoArchivo: 'Evidencia Hito 2 | Asesoría financiera | Flujo de caja proyectado', tipoAcompanamiento: 'Asesoría financiera', nombreHito: 'Flujo de caja proyectado' },
  ];
  for (const deliverable of cases) {
    const body = { ...sessionContext, ...deliverable, bitacoraId: null };
    globalThis.fetch = async (_url, options) => flowResponse({
      ...JSON.parse(options.body), verified: true, associated: true,
      fileId: 'drive-file-123', filePath: '/VC_CARGAS/test.pdf',
      webUrl: 'https://sharepoint.test/file',
    });
    try { assert.equal((await uploadWorker.fetch(request({ body }), env)).status, 201); }
    finally { globalThis.fetch = originalFetch; }
  }
});

test('rechaza contexto de sesión sin ID, modalidad contradictoria o hitos mal formados', async () => {
  const cases = [
    { bitacoraId: null },
    { tipoArchivo: 'Evidencia Hito 1', tipoAcompanamiento: 'Asesoría financiera' },
    { bitacoraId: null, tipoArchivo: 'Evidencia Hito 2 | Mentoría | Hito personalizado', tipoAcompanamiento: 'Mentoría', nombreHito: 'Hito personalizado' },
    { bitacoraId: null, tipoArchivo: 'Evidencia Hito 1 | Mentoría | Hito personalizado', tipoAcompanamiento: 'Mentoría', nombreHito: 'Hito personalizado' },
  ];
  for (const changes of cases) {
    const res = await uploadWorker.fetch(request({ body: { ...sessionContext, ...changes } }), env);
    assert.equal(res.status, 400);
  }
});

test('rechaza origen, tipo de archivo, nombre inseguro y ruta no permitida', async () => {
  const wrongOrigin = request({ headers: { Origin: 'https://example.com' } });
  assert.equal((await uploadWorker.fetch(wrongOrigin, env)).status, 403);
  for (const fileName of ['../otro.pdf', 'archivo.exe', 'archivo..pdf']) {
    assert.equal((await uploadWorker.fetch(request({ body: { ...sessionContext, fileName } }), env)).status, 400);
  }
  assert.equal((await uploadWorker.fetch(request({ path: '/ruta-arbitraria' }), env)).status, 404);
});

test('no confirma asociación cuyo contexto difiere de la solicitud', async () => {
  globalThis.fetch = async () => flowResponse({ empresaId: 99 });
  try {
    const res = await uploadWorker.fetch(request(), env);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error.includes('reintentar'), true);
  } finally { globalThis.fetch = originalFetch; }
});

test('no requiere bearer para cargar y rechaza solicitudes inválidas o demasiado grandes', async () => {
  globalThis.fetch = async () => flowResponse();
  try {
    const noBearer = await uploadWorker.fetch(request(), env);
    assert.equal(noBearer.status, 201);
    const oversized = new Request('https://upload.test/api/documentos', {
      method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: ' '.repeat(11 * 1024 * 1024),
    });
    assert.equal((await uploadWorker.fetch(oversized, env)).status, 413);
  } finally { globalThis.fetch = originalFetch; }
});
