import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { createRegistrationRouter } from '../src/routes/registrationRoutes.js';
import { createLoginHandler } from '../src/routes/loginHandler.js';

function png() {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (type, data) => {
    const name = Buffer.from(type); const body = Buffer.concat([name, data]); let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.from([0, 250, 20, 30, 255]))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createPool({ failOnLegalInsert = 0 } = {}) {
  const state = { users: [], companies: [], drivers: [], vehicles: [], acceptances: [], committedTransactions: 0, rolledBackTransactions: 0, acceptanceQueries: [], nextUserId: 100, nextProfileId: 200 };
  return {
    state,
    async getConnection() {
      const pending = { users: [], companies: [], drivers: [], vehicles: [], acceptances: [] };
      let legalInsertCount = 0;
      return {
        async beginTransaction() {},
        async execute(sql, values = []) {
          if (sql.includes('SELECT id FROM usuario WHERE email')) return [[...state.users, ...pending.users].filter((user) => user.email === values[0])];
          if (sql.includes('SELECT id FROM empresa WHERE cnpj')) return [[...state.companies, ...state.drivers, ...pending.companies, ...pending.drivers].filter((profile) => profile.cnpj === values[0] || profile.cnpj === values[1])];
          if (sql.includes('SELECT id FROM motorista WHERE cpf')) return [[...state.drivers, ...pending.drivers].filter((profile) => profile.cpf === values[0])];
          if (sql.startsWith('INSERT INTO usuario')) {
            const type = /'EMPRESA'/.test(sql) ? 'EMPRESA' : 'MOTORISTA';
            const user = { id: state.nextUserId++, email: values[0], senha: values[1], tipo_usuario: type, status: 1 };
            pending.users.push(user); return [{ insertId: user.id }];
          }
          if (sql.startsWith('INSERT INTO empresa')) {
            const profile = { id: state.nextProfileId++, usuario_id: values[0], razao_social: values[1], cnpj: values[3] };
            pending.companies.push(profile); return [{ insertId: profile.id }];
          }
          if (sql.startsWith('INSERT INTO motorista')) {
            const profile = { id: state.nextProfileId++, usuario_id: values[0], nome: values[1], cpf: values[2], cnpj: values[3], foto: values[5] };
            pending.drivers.push(profile); return [{ insertId: profile.id }];
          }
          if (sql.startsWith('INSERT INTO veiculo')) {
            pending.vehicles.push({ motorista_id: values[0], placa: values[1] }); return [{ insertId: 1 }];
          }
          if (sql.startsWith('INSERT INTO aceite_documento')) {
            legalInsertCount += 1; state.acceptanceQueries.push({ sql, values });
            if (failOnLegalInsert === legalInsertCount) throw new Error('simulated acceptance insert failure');
            pending.acceptances.push({ usuario_id: values[0], tipo_perfil: values[1], tipo_documento: values[2], natureza_registro: values[3], versao_documento: values[4], aceito_em: new Date() });
            return [{ insertId: state.acceptanceQueries.length }];
          }
          throw new Error(`Unexpected SQL: ${sql}`);
        },
        async commit() {
          for (const key of Object.keys(pending)) state[key].push(...pending[key]);
          state.committedTransactions += 1;
        },
        async rollback() { state.rolledBackTransactions += 1; },
        release() {},
      };
    },
    async execute(sql, values = []) {
      if (sql.includes('FROM usuario') && sql.includes('WHERE email = ?')) return [[...state.users].filter((user) => user.email === values[0])];
      throw new Error(`Unexpected pool SQL: ${sql}`);
    }
  };
}

async function withApi(run, options = {}) {
  const storage = await mkdtemp(path.join(os.tmpdir(), 'biocargo-registration-'));
  const pool = createPool(options);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { regenerate(callback) { callback(null); }, save(callback) { callback(null); } };
    next();
  });
  app.use(createRegistrationRouter(pool, { driverPhotoStorageDir: storage, registrationLimiter: (_req, _res, next) => next() }));
  app.post('/api/v1/auth/login', createLoginHandler(pool));
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`, pool, storage); }
  finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(storage, { recursive: true, force: true });
  }
}

const companyBody = (extras = {}) => ({ razaoSocial: 'Empresa Teste', nomeFantasia: '', cnpj: '11222333000181', telefone: '', email: 'empresa@example.test', senha: 'SenhaTeste123!', aceiteLegal: true, ...extras });
const driverBody = (extras = {}) => ({ nomeCompleto: 'Motorista Teste', cpf: '00000000191', cnpj: '11222333000181', telefone: '', email: 'motorista@example.test', senha: 'SenhaTeste123!', veiculos: [], aceiteLegal: true, ...extras });

test('company registration stores separate legal records and the new account can log in', async () => withApi(async (base, pool) => {
  const response = await fetch(`${base}/api/v1/auth/register/company`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(companyBody({ tipoPerfil: 'ADMIN', versaoDocumento: '99.0', aceitoEm: '2000-01-01T00:00:00Z' })) });
  assert.equal(response.status, 201);
  const account = pool.state.users[0];
  assert.equal(account.tipo_usuario, 'EMPRESA');
  const login = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'EMPRESA@example.test', senha: 'SenhaTeste123!' }) });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).data.usuario.id, account.id);
  assert.equal(pool.state.companies[0].usuario_id, account.id);
  assert.deepEqual(pool.state.acceptances.map(({ tipo_documento, natureza_registro, tipo_perfil, usuario_id, versao_documento }) => ({ tipo_documento, natureza_registro, tipo_perfil, usuario_id, versao_documento })), [
    { tipo_documento: 'TERMOS_DE_USO', natureza_registro: 'ACEITE', tipo_perfil: 'EMPRESA', usuario_id: account.id, versao_documento: '1.0' },
    { tipo_documento: 'POLITICA_DE_PRIVACIDADE', natureza_registro: 'CIENCIA', tipo_perfil: 'EMPRESA', usuario_id: account.id, versao_documento: '1.0' },
  ]);
  assert.ok(pool.state.acceptances.every(({ aceito_em }) => Math.abs(Date.now() - aceito_em.getTime()) < 2000));
  assert.ok(pool.state.acceptanceQueries.every(({ sql, values }) => !/aceito_em/i.test(sql) && values.length === 5));
  assert.equal(pool.state.committedTransactions, 1);
}));

test('company registration rejects missing and invalid legal acknowledgement before opening a transaction', async () => withApi(async (base, pool) => {
  for (const value of [undefined, false, 'invalid']) {
    const body = companyBody();
    if (value === undefined) delete body.aceiteLegal; else body.aceiteLegal = value;
    const response = await fetch(`${base}/api/v1/auth/register/company`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 400);
  }
  assert.equal(pool.state.users.length, 0);
  assert.equal(pool.state.committedTransactions, 0);
}));

test('driver registration stores both records with the driver profile and persists vehicles in the same transaction', async () => withApi(async (base, pool) => {
  const body = driverBody({ veiculos: [{ placa: 'ABC1D23', renavam: '12345678901', marca: 'Fiat', modelo: 'Fiorino', ano: new Date().getFullYear() }] });
  const response = await fetch(`${base}/api/v1/auth/register/driver`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal(response.status, 201);
  const account = pool.state.users[0];
  assert.equal(pool.state.drivers[0].usuario_id, account.id);
  assert.equal(pool.state.vehicles[0].motorista_id, pool.state.drivers[0].id);
  assert.deepEqual(pool.state.acceptances.map(({ tipo_perfil, usuario_id }) => [tipo_perfil, usuario_id]), [['MOTORISTA', account.id], ['MOTORISTA', account.id]]);
  assert.equal(pool.state.committedTransactions, 1);
}));

test('driver registration rejects missing and invalid legal acknowledgement', async () => withApi(async (base, pool) => {
  for (const value of [undefined, false, 'invalid']) {
    const body = driverBody();
    if (value === undefined) delete body.aceiteLegal; else body.aceiteLegal = value;
    const response = await fetch(`${base}/api/v1/auth/register/driver`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 400);
  }
  assert.equal(pool.state.users.length, 0);
}));

test('driver registration retains photo upload support and accepts the required checkbox in multipart form', async () => withApi(async (base, pool, storage) => {
  const form = new FormData();
  const body = driverBody();
  for (const [key, value] of Object.entries(body)) form.set(key, key === 'veiculos' ? JSON.stringify(value) : key === 'aceiteLegal' ? 'true' : String(value));
  form.set('fotoPerfil', new Blob([png()], { type: 'image/png' }), 'profile.png');
  const response = await fetch(`${base}/api/v1/auth/register/driver`, { method: 'POST', body: form });
  assert.equal(response.status, 201);
  assert.ok(pool.state.drivers[0].foto);
  assert.equal(pool.state.acceptances.length, 2);
  assert.equal((await readdir(storage)).length, 1);
}));

test('failure while inserting either acknowledgement rolls back the account, profile and first acknowledgement', async () => withApi(async (base, pool) => {
  const response = await fetch(`${base}/api/v1/auth/register/company`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(companyBody()) });
  assert.equal(response.status, 500);
  assert.equal(pool.state.users.length, 0);
  assert.equal(pool.state.companies.length, 0);
  assert.equal(pool.state.acceptances.length, 0);
  assert.equal(pool.state.rolledBackTransactions, 1);
}, { failOnLegalInsert: 2 }));

test('driver registration rejects client supplied profile, version and timestamp fields', async () => withApi(async (base, pool) => {
  const response = await fetch(`${base}/api/v1/auth/register/driver`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(driverBody({ tipoPerfil: 'ADMIN', versaoDocumento: '99.0', aceitoEm: '2000-01-01T00:00:00Z' })) });
  assert.equal(response.status, 400);
  assert.equal(pool.state.users.length, 0);
}));
