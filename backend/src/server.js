import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { issueCsrfToken, createCsrfProtection } from './middleware/csrfProtection.js';
import { createApplicationReadiness, findMissingApplicationTables } from './utils/applicationReadiness.js';
import pool from './config/database.js';
import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import { requireAuthenticatedUser } from './middleware/authorization.js';
import { createProfileRouter } from './routes/profileRoutes.js';
import { createVehicleRouter } from './routes/vehicleRoutes.js';
import { createQualificationRouter } from './routes/qualificationRoutes.js';
import { createSearchRouter } from './routes/searchRoutes.js';
import { createInterestRouter, startInterestExpiryWorker } from './routes/interestRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAdminDemoRouter } from './routes/adminDemoRoutes.js';
import { createDemandRouter } from './routes/demandRoutes.js';
import { createDeliveryRouter } from './routes/deliveryRoutes.js';
import { createDriverPhotoRouter } from './routes/driverPhotoRoutes.js';
import { createRegistrationRouter } from './routes/registrationRoutes.js';
import { createLoginHandler } from './routes/loginHandler.js';

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === 'SUBSTITUA_POR_UM_SEGREDO_ALEATORIO_LOCAL') {
  throw new Error('SESSION_SECRET must be configured before starting the API.');
}
const MySQLStore = MySQLStoreFactory(session);
const readiness = createApplicationReadiness(pool);
let sessionMiddleware = null;
if (isProduction) app.set('trust proxy', 1);
const configuredCorsOrigins = new Set((process.env.CORS_ORIGINS || '')
  .split(',').map((origin) => origin.trim()).filter(Boolean));
const localCorsOrigins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
const allowedCorsOrigins = isProduction
  ? configuredCorsOrigins
  : new Set([...localCorsOrigins, ...configuredCorsOrigins]);
if (isProduction && allowedCorsOrigins.size === 0) {
  throw new Error('CORS_ORIGINS must contain at least one exact frontend origin in production.');
}
for (const origin of allowedCorsOrigins) {
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); }
  catch { throw new Error(`Invalid origin in CORS_ORIGINS: ${origin}`); }
  if (parsedOrigin.origin !== origin || parsedOrigin.username || parsedOrigin.password) {
    throw new Error(`CORS_ORIGINS entries must be exact origins without paths: ${origin}`);
  }
}
const cookieSameSite = (process.env.SESSION_COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax')).toLowerCase();
if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
  throw new Error('SESSION_COOKIE_SAME_SITE must be lax, strict, or none.');
}
if (cookieSameSite === 'none' && !isProduction && process.env.SESSION_COOKIE_SECURE !== 'true') {
  throw new Error('SameSite=None requires a secure cookie; use HTTPS or select Lax for local development.');
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Muitas tentativas de login. Tente novamente em alguns minutos.' }
});

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json());
app.use(cors({
  origin(origin, callback) {
    if (origin && allowedCorsOrigins.has(origin)) return callback(null, origin);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token']
}));
app.use('/api/v1', (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !allowedCorsOrigins.has(origin)) return res.status(403).json({ message: 'Origem não permitida.' });
  return next();
});

// Sessões armazenadas no MySQL
function createSessionMiddleware(sessionStore) {
  return session({
    name: 'biocargo.sid',
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: isProduction || process.env.SESSION_COOKIE_SECURE === 'true',
      sameSite: cookieSameSite,
      ...(process.env.SESSION_COOKIE_DOMAIN ? { domain: process.env.SESSION_COOKIE_DOMAIN } : {}),
      maxAge: 1000 * 60 * 60 * 24
    }
  });
}

async function waitForBusinessSchema() {
  let lastLog = 0;
  while (true) {
    try {
      const missingTables = (await findMissingApplicationTables(pool))
        .filter((table) => table !== 'sessions');
      if (missingTables.length === 0) return;
      if (Date.now() - lastLog >= 15_000) {
        console.log(`Database is reachable; waiting for ${missingTables.length} business table(s).`);
        lastLog = Date.now();
      }
    } catch {
      if (Date.now() - lastLog >= 15_000) {
        console.log('Waiting for the MySQL database to become available.');
        lastLog = Date.now();
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
}

async function initializeApplicationDependencies() {
  await waitForBusinessSchema();

  while (true) {
    let store;
    try {
      store = new MySQLStore({}, pool);
      await store.onReady();
      const missingTables = await findMissingApplicationTables(pool);
      if (missingTables.length > 0) {
        throw new Error('The application schema or session table is incomplete.');
      }

      sessionMiddleware = createSessionMiddleware(store);
      readiness.setSessionStoreReady(true);
      await readiness.refresh();
      if (!readiness.isReady()) throw new Error('Application dependencies are not ready.');

      startInterestExpiryWorker(pool);
      console.log('MySQL, business schema and session store are ready.');
      return;
    } catch (error) {
      readiness.setSessionStoreReady(false);
      await store?.close().catch(() => {});
      console.error('Session store initialization failed; retrying.');
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
}

app.get('/api/v1/health', readiness.healthHandler);
app.use('/api/v1', readiness.middleware);
app.use('/api/v1', (req, res, next) => {
  if (!sessionMiddleware) {
    return res.status(503).json({ status: 'STARTING', message: 'API ainda não está pronta.' });
  }
  return sessionMiddleware(req, res, next);
});

app.get('/api/v1/auth/csrf', issueCsrfToken);
app.use('/api/v1', createCsrfProtection({ allowedOrigins: allowedCorsOrigins }));

app.use('/api/v1', createProfileRouter(pool));
app.use('/api/v1', createVehicleRouter(pool));
app.use('/api/v1', createQualificationRouter(pool));
app.use('/api/v1', createSearchRouter(pool));
app.use('/api/v1', createInterestRouter(pool));
app.use('/api/v1', createDemandRouter(pool));
app.use('/api/v1', createDeliveryRouter(pool));
app.use('/api/v1', createDriverPhotoRouter(pool));
app.use(createRegistrationRouter(pool));
app.use('/api/v1', createAdminRouter(pool));
app.use('/api/v1', createAdminDemoRouter(pool));
// Login
app.post('/api/v1/auth/login', loginLimiter, createLoginHandler(pool));

// Consultar sessão atual
app.get('/api/v1/auth/me', requireAuthenticatedUser(pool), (req, res) => {
  if (!req.session.usuario) {
    return res.status(401).json({
      message: 'Usuário não autenticado.'
    });
  }

  return res.status(200).json({
    data: {
      usuario: req.session.usuario
    }
  });
});

// Logout
app.post('/api/v1/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('Erro ao encerrar sessão:', error.message);
      return res.status(500).json({
        message: 'Não foi possível encerrar a sessão.'
      });
    }

    res.clearCookie('biocargo.sid');

    return res.status(200).json({
      message: 'Logout realizado com sucesso.'
    });
  });
});

// Verificação da API e conexão com MySQL


app.use('/api/v1', (req, res) => {
  return res.status(404).json({ message: 'Rota da API não encontrada.' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Corpo JSON inválido.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Corpo da requisição excede o limite permitido.' });
  }
  console.error('Erro inesperado ao processar requisição da API.');
  return res.status(500).json({ message: 'Não foi possível processar a requisição.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`BioCargo API listening on port ${PORT}`);
  void initializeApplicationDependencies().catch((error) => {
    console.error(`Application dependency initialization failed: ${error.message}`);
  });
});
