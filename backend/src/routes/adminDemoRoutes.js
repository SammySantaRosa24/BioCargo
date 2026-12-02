import { Router } from 'express';
import { requireAuthenticatedUser } from '../middleware/authorization.js';

const DEMAND_STATUS_COLUMNS = {
  ABERTA: 'demandasAbertas',
  EM_NEGOCIACAO: 'demandasEmNegociacao',
  EM_ANDAMENTO: 'demandasEmAndamento',
  FINALIZADA: 'demandasFinalizadas',
  CANCELADA: 'demandasCanceladas',
  EXPIRADA: 'demandasExpiradas',
};

function parsePagination(query) {
  if (Object.keys(query).some((key) => !['page', 'limit'].includes(key))) return null;

  const pageValue = query.page === undefined ? '1' : String(query.page);
  const limitValue = query.limit === undefined ? '10' : String(query.limit);
  if (!/^[1-9]\d{0,5}$/.test(pageValue) || !/^[1-9]\d{0,2}$/.test(limitValue)) return null;

  const page = Number(pageValue);
  const limit = Number(limitValue);
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit) || limit > 25) return null;

  return { page, limit, offset: (page - 1) * limit };
}

function toCount(value) {
  return Number(value || 0);
}

export function createAdminDemoRouter(pool) {
  const router = Router();
  const requireActiveSession = requireAuthenticatedUser(pool);

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    return next();
  });

  router.get('/admin-demo/summary', requireActiveSession, async (_req, res) => {
    try {
      const sql = [
        'SELECT',
        '  (SELECT COUNT(*) FROM empresa) AS empresas,',
        '  (SELECT COUNT(*) FROM motorista) AS motoristas,',
        '  (SELECT COUNT(*) FROM usuario) AS usuarios,',
        '  (SELECT COUNT(*) FROM usuario WHERE status = TRUE) AS usuariosAtivos,',
        '  (SELECT COUNT(*) FROM usuario WHERE status = FALSE) AS usuariosInativos,',
        '  (SELECT COUNT(*) FROM demanda) AS demandas,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'ABERTA\') AS demandasAbertas,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'EM_NEGOCIACAO\') AS demandasEmNegociacao,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'EM_ANDAMENTO\') AS demandasEmAndamento,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'FINALIZADA\') AS demandasFinalizadas,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'CANCELADA\') AS demandasCanceladas,',
        '  (SELECT COUNT(*) FROM demanda WHERE status = \'EXPIRADA\') AS demandasExpiradas',
      ].join('\n');
      const [rows] = await pool.execute(sql);
      const row = rows[0] || {};
      return res.json({
        data: {
          empresas: toCount(row.empresas),
          motoristas: toCount(row.motoristas),
          usuarios: toCount(row.usuarios),
          usuariosAtivos: toCount(row.usuariosAtivos),
          usuariosInativos: toCount(row.usuariosInativos),
          demandas: toCount(row.demandas),
          demandasPorStatus: Object.fromEntries(Object.entries(DEMAND_STATUS_COLUMNS).map(([status, column]) => [
            status,
            toCount(row[column]),
          ])),
        },
      });
    } catch {
      return res.status(500).json({ message: 'Não foi possível carregar os indicadores demonstrativos.' });
    }
  });

  router.get('/admin-demo/users', requireActiveSession, async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Parâmetros de paginação inválidos.' });

    try {
      const [counts] = await pool.execute('SELECT COUNT(*) AS total FROM usuario');
      const [rows] = await pool.execute(
        'SELECT tipo_usuario AS tipoUsuario, status AS ativo, ' +
          "DATE_FORMAT(data_cadastro, '%Y-%m') AS mesCadastro " +
          'FROM usuario ORDER BY data_cadastro DESC, id DESC LIMIT ? OFFSET ?',
        [pagination.limit, pagination.offset],
      );
      return res.json({
        data: rows.map((user, index) => ({
          rotulo: 'Conta ' + (pagination.offset + index + 1),
          tipoUsuario: user.tipoUsuario,
          ativo: Boolean(user.ativo),
          mesCadastro: user.mesCadastro,
        })),
        meta: {
          page: pagination.page,
          limit: pagination.limit,
          total: toCount(counts[0]?.total),
        },
      });
    } catch {
      return res.status(500).json({ message: 'Não foi possível listar as contas demonstrativas.' });
    }
  });

  router.get('/admin-demo/demands', requireActiveSession, async (req, res) => {
    const pagination = parsePagination(req.query);
    if (!pagination) return res.status(400).json({ message: 'Parâmetros de paginação inválidos.' });

    try {
      const [counts] = await pool.execute('SELECT COUNT(*) AS total FROM demanda');
      const [rows] = await pool.execute(
        'SELECT status, porte, DATE_FORMAT(data_transporte, \'%Y-%m-%d\') AS dataTransporte, ' +
          "DATE_FORMAT(data_criacao, '%Y-%m') AS mesCriacao " +
          'FROM demanda ORDER BY data_criacao DESC, id DESC LIMIT ? OFFSET ?',
        [pagination.limit, pagination.offset],
      );
      return res.json({
        data: rows.map((demand, index) => ({
          rotulo: 'Demanda ' + (pagination.offset + index + 1),
          status: demand.status,
          porte: demand.porte,
          dataTransporte: demand.dataTransporte,
          mesCriacao: demand.mesCriacao,
        })),
        meta: {
          page: pagination.page,
          limit: pagination.limit,
          total: toCount(counts[0]?.total),
        },
      });
    } catch {
      return res.status(500).json({ message: 'Não foi possível listar as demandas demonstrativas.' });
    }
  });

  return router;
}
