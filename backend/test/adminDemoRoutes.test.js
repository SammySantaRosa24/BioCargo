import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { createAdminRouter } from '../src/routes/adminRoutes.js';
import { createAdminDemoRouter } from '../src/routes/adminDemoRoutes.js';

function makePool() {
  const calls = [];
  const users = new Map([
    [1, { id: 1, tipo_usuario: 'EMPRESA', status: 1 }],
    [2, { id: 2, tipo_usuario: 'MOTORISTA', status: 1 }],
    [3, { id: 3, tipo_usuario: 'EMPRESA', status: 0 }],
    [4, { id: 4, tipo_usuario: 'ADMIN', status: 1 }],
  ]);
  return {
    calls,
    async execute(sql, values = []) {
      calls.push({ sql, values });
      if (sql.includes('FROM usuario WHERE id = ? LIMIT 1')) {
        const user = users.get(Number(values[0]));
        return [user ? [{ ...user }] : []];
      }
      if (sql.includes('AS demandasAbertas')) {
        return [[{
          empresas: 2,
          motoristas: 3,
          usuarios: 5,
          usuariosAtivos: 4,
          usuariosInativos: 1,
          demandas: 6,
          demandasAbertas: 1,
          demandasEmNegociacao: 1,
          demandasEmAndamento: 1,
          demandasFinalizadas: 1,
          demandasCanceladas: 1,
          demandasExpiradas: 1,
        }]];
      }
      if (sql === 'SELECT COUNT(*) AS total FROM usuario') return [[{ total: 5 }]];
      if (sql.includes('DATE_FORMAT(data_cadastro')) {
        return [[{
          tipoUsuario: 'EMPRESA',
          ativo: 1,
          mesCadastro: '2026-12',
          id: 99,
          email: 'private@example.test',
          nome: 'Private Name',
          cnpj: '00.000.000/0001-00',
          telefone: '000000000',
        }]];
      }
      if (sql === 'SELECT COUNT(*) AS total FROM demanda') return [[{ total: 6 }]];
      if (sql.includes('DATE_FORMAT(data_transporte')) {
        return [[{
          status: 'ABERTA',
          porte: 'MEDIO',
          dataTransporte: '2026-12-15',
          mesCriacao: '2026-12',
          id: 77,
          titulo: 'Private title',
          descricao: 'Private description',
          origemEndereco: 'Private address',
          valorOferecido: 999,
          empresaNome: 'Private company',
        }]];
      }
      if (/^\s*(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|TRUNCATE)\b/i.test(sql)) {
        throw new Error('Demo API must not execute write SQL.');
      }
      return [[]];
    },
  };
}

async function withApi(run) {
  const pool = makePool();
  const app = express();
  app.use((req, _res, next) => {
    const userId = Number(req.get('x-test-user'));
    req.session = {
      ...(userId ? { usuario: { id: userId } } : {}),
      destroy(callback) { callback(); },
    };
    next();
  });
  app.use('/api/v1', createAdminRouter(pool));
  app.use('/api/v1', createAdminDemoRouter(pool));
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    await run('http://127.0.0.1:' + address.port, pool);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('admin demo requires a valid authenticated session', async () => {
  await withApi(async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/v1/admin-demo/summary');
    assert.equal(response.status, 401);
  });
});

test('active company and driver sessions can read current demo information', async () => {
  await withApi(async (baseUrl) => {
    for (const userId of [1, 2]) {
      const response = await fetch(baseUrl + '/api/v1/admin-demo/summary', {
        headers: { 'x-test-user': String(userId) },
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control') || '', /private.*no-store/);
      const { data } = await response.json();
      assert.deepEqual(data.demandasPorStatus, {
        ABERTA: 1,
        EM_NEGOCIACAO: 1,
        EM_ANDAMENTO: 1,
        FINALIZADA: 1,
        CANCELADA: 1,
        EXPIRADA: 1,
      });
      assert.equal(data.empresas, 2);
      assert.equal(data.motoristas, 3);
      assert.equal(data.usuarios, 5);
    }
  });
});

test('inactive accounts cannot read demo data', async () => {
  await withApi(async (baseUrl) => {
    const response = await fetch(baseUrl + '/api/v1/admin-demo/users', {
      headers: { 'x-test-user': '3' },
    });
    assert.equal(response.status, 401);
  });
});

test('demo listings return allowlisted fields and validate pagination', async () => {
  await withApi(async (baseUrl, pool) => {
    const users = await fetch(baseUrl + '/api/v1/admin-demo/users?page=1&limit=10', {
      headers: { 'x-test-user': '1' },
    });
    assert.equal(users.status, 200);
    const userBody = await users.json();
    assert.deepEqual(Object.keys(userBody.data[0]).sort(), ['ativo', 'mesCadastro', 'rotulo', 'tipoUsuario']);
    assert.equal(JSON.stringify(userBody).includes('private@example.test'), false);
    assert.equal(JSON.stringify(userBody).includes('00.000.000/0001-00'), false);

    const demands = await fetch(baseUrl + '/api/v1/admin-demo/demands?page=1&limit=10', {
      headers: { 'x-test-user': '1' },
    });
    assert.equal(demands.status, 200);
    const demandBody = await demands.json();
    assert.deepEqual(Object.keys(demandBody.data[0]).sort(), ['dataTransporte', 'mesCriacao', 'porte', 'rotulo', 'status']);
    assert.equal(JSON.stringify(demandBody).includes('Private address'), false);
    assert.equal(JSON.stringify(demandBody).includes('Private title'), false);
    assert.equal(JSON.stringify(demandBody).includes('Private company'), false);

    const callsBeforeInvalid = pool.calls.length;
    const invalid = await fetch(baseUrl + '/api/v1/admin-demo/users?page=0&limit=100', {
      headers: { 'x-test-user': '1' },
    });
    assert.equal(invalid.status, 400);
    assert.equal(pool.calls.length, callsBeforeInvalid + 1);
    assert.match(pool.calls.at(-1).sql, /FROM usuario WHERE id = \? LIMIT 1/);
  });
});

test('demo APIs expose no mutation routes and regular users remain blocked from original ADMIN routes', async () => {
  await withApi(async (baseUrl, pool) => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const write = await fetch(baseUrl + '/api/v1/admin-demo/users', {
        method,
        headers: { 'x-test-user': '1' },
      });
      assert.equal(write.status, 404);
    }

    const adminOnly = await fetch(baseUrl + '/api/v1/admin/dashboard/summary', {
      headers: { 'x-test-user': '1' },
    });
    assert.equal(adminOnly.status, 403);

    assert.equal(pool.calls.some(({ sql }) => /^\s*(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|TRUNCATE)\b/i.test(sql)), false);
  });
});
