import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { createDeliveryRouter } from '../src/routes/deliveryRoutes.js';

function makePool() {
  const state = { status: 'EM_ANDAMENTO', proof: null, services: [
    { ownerUserId: 3, interesseStatus: 'RECUSADO', statusDemanda: 'EM_ANDAMENTO', demandaId: 12 },
    { ownerUserId: 5, interesseStatus: 'RECUSADO', statusDemanda: 'EM_ANDAMENTO', demandaId: 17 },
    { ownerUserId: 3, interesseStatus: 'ACEITO', statusDemanda: 'EM_ANDAMENTO', demandaId: 8 },
    { ownerUserId: 3, interesseStatus: 'PENDENTE', statusDemanda: 'ABERTA', demandaId: 13 },
    { ownerUserId: 3, interesseStatus: 'ACEITO', statusDemanda: 'FINALIZADA', demandaId: 14 },
  ] };
  async function execute(sql, values = []) {
    if (sql.includes('FROM usuario')) {
      const id = Number(values[0]);
      return [[{ id, tipo_usuario: id === 1 || id === 2 ? 'EMPRESA' : id === 4 ? 'ADMIN' : 'MOTORISTA', status: 1 }]];
    }
    if (sql.includes('SELECT id FROM empresa WHERE usuario_id')) return [[{ id: Number(values[0]) * 10 }]];
    if (sql.includes('FROM interesse i INNER JOIN motorista m') && sql.includes('AS interesseStatus')) {
      const [ownerUserId, group] = values;
      const rows = state.services.filter((service) => service.ownerUserId === Number(ownerUserId) && (
        (group === 'recusadas' && service.interesseStatus === 'RECUSADO') ||
        (group === 'ativas' && ['PENDENTE', 'ACEITO'].includes(service.interesseStatus) && !['FINALIZADA', 'CANCELADA', 'EXPIRADA'].includes(service.statusDemanda)) ||
        (group === 'historico' && (['FINALIZADA', 'CANCELADA', 'EXPIRADA'].includes(service.statusDemanda) || service.interesseStatus === 'CANCELADO') && service.interesseStatus !== 'RECUSADO')
      ));
      return [rows];
    }
    if (sql.includes('SELECT d.id, d.status AS demandaStatus')) {
      return [Number(values[1]) === 3 ? [{ id: 8, demandaStatus: state.status, interesseId: 9, motoristaId: 30 }] : []];
    }
    if (sql.includes('SELECT id FROM comprovante_entrega WHERE demanda_id')) return [state.proof ? [{ id: 12 }] : []];
    if (sql.includes('INSERT INTO comprovante_entrega')) {
      const [demandaId, interesseId, motoristaId, nomeArquivo, mimeType, size, date, time, name, notes] = values;
      state.proof = { id: 12, demandaId, interesseId, motoristaId, nomeArquivo, mime_type: mimeType, tamanho_bytes: size, dataEntrega: date, horarioEntrega: time, nomeRecebedor: name, observacoes: notes, empresa_id: 10 };
      return [{ insertId: 12 }];
    }
    if (sql.startsWith("UPDATE demanda SET status = 'FINALIZADA'")) { state.status = 'FINALIZADA'; return [{ affectedRows: 1 }]; }
    if (sql.includes('FROM comprovante_entrega c INNER JOIN interesse i')) {
      if (!state.proof) return [[]];
      return [[{ nome_arquivo: state.proof.nomeArquivo, mime_type: state.proof.mime_type, empresa_id: 10, motoristaUsuarioId: 3 }]];
    }
    return [[]];
  }
  return {
    state, execute,
    async getConnection() { return { execute, async beginTransaction() {}, async commit() {}, async rollback() {}, release() {} }; },
  };
}

async function withApi(callback) {
  const storage = await mkdtemp(path.join(os.tmpdir(), 'biocargo-proof-'));
  const pool = makePool();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const id = Number(req.get('x-test-user'));
    req.session = { ...(id ? { usuario: { id } } : {}), destroy(callback) { callback(); } };
    next();
  });
  app.use('/api/v1', createDeliveryRouter(pool, { storageDir: storage }));
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`, pool, storage); }
  finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(storage, { recursive: true, force: true });
  }
}

function validPng() {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (type, data) => {
    const name = Buffer.from(type);
    const payload = Buffer.concat([name, data]);
    let crc = 0xffffffff;
    for (const byte of payload) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, payload, checksum]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from([0,255,0,0,255]))), chunk('IEND', Buffer.alloc(0))]);
}
function completionForm() {
  const form = new FormData();
  const png = validPng();
  form.set('comprovante', new Blob([png], { type: 'image/png' }), 'entrega.png');
  form.set('dataEntrega', '2026-11-23');
  form.set('horarioEntrega', '14:25');
  form.set('nomeRecebedor', 'Pessoa Recebedora');
  form.set('observacoes', 'Embalagem íntegra.');
  return form;
}

test('driver completes only an accepted in-progress service and authorized participants can view its private proof', async () => {
  await withApi(async (base, pool, storage) => {
    const completed = await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: completionForm() });
    assert.equal(completed.status, 201);
    assert.equal((await completed.json()).data.status, 'FINALIZADA');
    assert.equal(pool.state.status, 'FINALIZADA');

    const image = await fetch(`${base}/api/v1/demands/8/proof`, { headers: { 'x-test-user': '1' } });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.equal((await image.arrayBuffer()).byteLength > 0, true);

    const denied = await fetch(`${base}/api/v1/demands/8/proof`, { headers: { 'x-test-user': '2' } });
    assert.equal(denied.status, 404);
    const duplicate = await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: completionForm() });
    assert.equal(duplicate.status, 409);
    assert.equal((await readdir(storage)).length, 1);
    const adminImage = await fetch(`${base}/api/v1/demands/8/proof`, { headers: { 'x-test-user': '4' } });
    assert.equal(adminImage.status, 200);
  });
});

test('completion reports each required delivery field separately', async () => {
  await withApi(async (base) => {
    for (const field of ['dataEntrega', 'horarioEntrega', 'nomeRecebedor', 'observacoes']) {
      const form = completionForm(); form.delete(field);
      const response = await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: form });
      assert.equal(response.status, 422);
      const body = await response.json();
      assert.ok(body.errors[field], `expected validation error for ${field}`);
    }
    const whitespace = completionForm(); whitespace.set('observacoes', '   ');
    const response = await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: whitespace });
    assert.equal(response.status, 422);
    assert.ok((await response.json()).errors.observacoes);
  });
});
test('completion rejects unauthenticated users, other drivers, missing fields, and invalid image data', async () => {
  await withApi(async (base) => {
    assert.equal((await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', body: completionForm() })).status, 401);
    assert.equal((await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '5' }, body: completionForm() })).status, 404);
    const empty = new FormData();
    empty.set('dataEntrega', '2026-11-23'); empty.set('horarioEntrega', '14:25'); empty.set('nomeRecebedor', 'Recebedor');
    empty.set('comprovante', new Blob(['isto não é PNG'], { type: 'image/png' }), 'fake.png');
    assert.equal((await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: empty })).status, 422);
    const badDate = completionForm(); badDate.set('dataEntrega', '2026-02-31');
    assert.equal((await fetch(`${base}/api/v1/drivers/me/services/8/complete`, { method: 'POST', headers: { 'x-test-user': '3' }, body: badDate })).status, 422);
  });
});

test('drivers can list only their own refused proposals separately from active services and history', async () => {
  await withApi(async (base, pool) => {
    const refused = await fetch(`${base}/api/v1/drivers/me/services?grupo=recusadas`, { headers: { 'x-test-user': '3' } });
    assert.equal(refused.status, 200);
    const refusedRows = (await refused.json()).data;
    assert.deepEqual(refusedRows.map(({ interesseStatus, demandaId }) => ({ interesseStatus, demandaId })), [
      { interesseStatus: 'RECUSADO', demandaId: 12 },
    ]);
    const otherDriverRefused = await fetch(`${base}/api/v1/drivers/me/services?grupo=recusadas`, { headers: { 'x-test-user': '5' } });
    assert.equal(otherDriverRefused.status, 200);
    assert.deepEqual((await otherDriverRefused.json()).data.map(({ demandaId }) => demandaId), [17]);

    const active = await fetch(`${base}/api/v1/drivers/me/services?grupo=ativas`, { headers: { 'x-test-user': '3' } });
    assert.equal(active.status, 200);
    assert.deepEqual((await active.json()).data.map((service) => service.interesseStatus).sort(), ['ACEITO', 'PENDENTE']);

    const history = await fetch(`${base}/api/v1/drivers/me/services?grupo=historico`, { headers: { 'x-test-user': '3' } });
    assert.equal(history.status, 200);
    assert.deepEqual((await history.json()).data.map(({ interesseStatus, statusDemanda }) => ({ interesseStatus, statusDemanda })), [
      { interesseStatus: 'ACEITO', statusDemanda: 'FINALIZADA' },
    ]);

    const unauthenticated = await fetch(`${base}/api/v1/drivers/me/services?grupo=recusadas`);
    assert.equal(unauthenticated.status, 401);
  });
});

test('refused proposals cannot be requested as active services or history', async () => {
  await withApi(async (base) => {
    const active = await fetch(`${base}/api/v1/drivers/me/services?grupo=ativas`, { headers: { 'x-test-user': '3' } });
    const history = await fetch(`${base}/api/v1/drivers/me/services?grupo=historico`, { headers: { 'x-test-user': '3' } });
    assert.equal(active.status, 200);
    assert.equal(history.status, 200);
    assert.equal((await history.json()).data.some((service) => service.interesseStatus === 'RECUSADO'), false);
  });
});
