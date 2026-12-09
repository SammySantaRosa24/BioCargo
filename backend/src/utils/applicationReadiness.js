export const REQUIRED_APPLICATION_TABLES = Object.freeze([
  'usuario',
  'empresa',
  'motorista',
  'qualificacao',
  'veiculo',
  'demanda',
  'interesse',
  'comprovante_entrega',
  'aceite_documento',
  'sessions'
]);

export async function findMissingApplicationTables(pool) {
  const placeholders = REQUIRED_APPLICATION_TABLES.map(() => '?').join(', ');
  const [rows] = await pool.execute(
    `SELECT table_name AS tableName
       FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name IN (${placeholders})`,
    REQUIRED_APPLICATION_TABLES
  );
  const available = new Set(rows.map((row) => row.tableName));
  return REQUIRED_APPLICATION_TABLES.filter((table) => !available.has(table));
}

export function createApplicationReadiness(pool) {
  let sessionStoreReady = false;
  let ready = false;

  async function refresh() {
    try {
      const missingTables = await findMissingApplicationTables(pool);
      ready = sessionStoreReady && missingTables.length === 0;
      return { ready, missingTables };
    } catch {
      ready = false;
      return { ready: false, missingTables: [...REQUIRED_APPLICATION_TABLES] };
    }
  }

  return {
    isReady: () => ready,
    setSessionStoreReady(value) {
      sessionStoreReady = Boolean(value);
      if (!sessionStoreReady) ready = false;
    },
    refresh,
    healthHandler: async (_req, res) => {
      const status = await refresh();
      if (!status.ready) {
        return res.status(503).json({ status: 'STARTING', message: 'API ainda não está pronta.' });
      }
      return res.status(200).json({
        status: 'OK',
        message: 'API BioCargo funcionando!',
        database: 'Conectado'
      });
    },
    middleware(_req, res, next) {
      if (!ready) {
        return res.status(503).json({ status: 'STARTING', message: 'API ainda não está pronta.' });
      }
      return next();
    }
  };
}
