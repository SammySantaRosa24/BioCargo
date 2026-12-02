import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { issueCsrfToken, createCsrfProtection } from './middleware/csrfProtection.js';
import { resolvePrivateStoragePath } from './utils/storagePaths.js';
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
import { isValidCnpj, isValidCpf, normalizeCnpj, normalizeCpf } from './utils/brazilianDocuments.js';
import { hashPassword, verifyPassword } from './utils/passwords.js';
import { isCnpjAvailable } from './utils/registrationValidation.js';
import { inspectPrivateImage, optionalMultipartRaw, parseMultipartBody, removePrivateFile, storePrivateImage } from './utils/privateImages.js';

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const driverPhotoStorageDir = resolvePrivateStoragePath('driver-photos', 'DRIVER_PHOTO_STORAGE_DIR');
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
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Muitas tentativas de cadastro. Tente novamente mais tarde.' }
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
app.use('/api/v1', createAdminRouter(pool));
app.use('/api/v1', createAdminDemoRouter(pool));
// Cadastro de empresa
app.post('/api/v1/auth/register/company', registrationLimiter, async (req, res) => {
  const {
    razaoSocial,
    nomeFantasia,
    cnpj,
    telefone,
    email,
    senha
  } = req.body;

  if (
    typeof razaoSocial !== 'string' || !razaoSocial.trim() ||
    typeof cnpj !== 'string' || !cnpj.trim() ||
    typeof email !== 'string' || !email.trim() ||
    typeof senha !== 'string' || !senha
  ) {
    return res.status(400).json({
      message: 'Preencha todos os campos obrigatórios.'
    });
  }

  const emailNormalizado = email.trim().toLowerCase();
  const cnpjNormalizado = normalizeCnpj(cnpj);
  if (emailNormalizado.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado)) {
    return res.status(422).json({ message: 'Informe um e-mail válido.' });
  }
  if (!isValidCnpj(cnpjNormalizado)) {
    return res.status(422).json({ message: 'O CNPJ deve conter 14 números com dígitos verificadores válidos.' });
  }

  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      'SELECT id FROM usuario WHERE email = ?',
      [emailNormalizado]
    );

    if (usuarios.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        message: 'Este e-mail já está cadastrado.'
      });
    }

    if (!(await isCnpjAvailable(connection, cnpjNormalizado))) {
      await connection.rollback();
      return res.status(409).json({
        message: 'Este CNPJ já está cadastrado.'
      });
    }

    const senhaHash = await hashPassword(senha);

    const [usuarioResult] = await connection.execute(
      `INSERT INTO usuario (email, senha, tipo_usuario)
       VALUES (?, ?, 'EMPRESA')`,
      [emailNormalizado, senhaHash]
    );

    const [empresaResult] = await connection.execute(
      `INSERT INTO empresa (
        usuario_id, razao_social, nome_fantasia, cnpj, telefone
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        usuarioResult.insertId,
        razaoSocial.trim(),
        nomeFantasia?.trim() || null,
        cnpjNormalizado,
        telefone?.trim() || null
      ]
    );

    await connection.commit();

    return res.status(201).json({
      data: {
        usuario: {
          id: usuarioResult.insertId,
          tipoUsuario: 'EMPRESA'
        },
        empresa: {
          id: empresaResult.insertId
        }
      }
    });

  } catch (error) {
    if (connection) await connection.rollback();

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'E-mail ou CNPJ já cadastrado.'
      });
    }

    console.error('Erro ao cadastrar empresa:', error.message);

    return res.status(500).json({
      message: 'Não foi possível realizar o cadastro.'
    });

  } finally {
    if (connection) connection.release();
  }
});

// Cadastro de motorista PJ
app.post('/api/v1/auth/register/driver', registrationLimiter, optionalMultipartRaw('7mb'), async (req, res) => {
  let requestBody = req.body;
  let profilePhoto = null;
  if (Buffer.isBuffer(requestBody)) {
    const parsed = parseMultipartBody(requestBody, req.headers['content-type'] || '');
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    requestBody = parsed.fields;
    profilePhoto = requestBody.fotoPerfil || null;
  }
  if (requestBody?.veiculos && typeof requestBody.veiculos === 'string') {
    try { requestBody.veiculos = JSON.parse(requestBody.veiculos); }
    catch { return res.status(400).json({ message: 'A lista de veículos deve ser um JSON válido.' }); }
  }
  const allowedFields = new Set(['nomeCompleto', 'cpf', 'cnpj', 'telefone', 'email', 'senha', 'veiculos', 'fotoPerfil']);
  if (!requestBody || typeof requestBody !== 'object' || Array.isArray(requestBody) ||
      Object.keys(requestBody).some((key) => !allowedFields.has(key))) {
    return res.status(400).json({ message: 'O cadastro contém campos não permitidos.' });
  }
  const {
    nomeCompleto,
    cpf,
    cnpj,
    telefone,
    email,
    senha,
    veiculos = []
  } = requestBody;

  const profileImage = profilePhoto ? inspectPrivateImage(profilePhoto) : null;
  if (profilePhoto && !profileImage) return res.status(422).json({ message: 'A foto deve ser uma imagem JPG ou PNG válida de até 5 MB.', errors: { fotoPerfil: 'Selecione uma imagem válida.' } });

  if (
    typeof nomeCompleto !== 'string' || !nomeCompleto.trim() ||
    typeof cpf !== 'string' || !cpf.trim() ||
    typeof cnpj !== 'string' || !cnpj.trim() ||
    typeof email !== 'string' || !email.trim() ||
    typeof senha !== 'string' || !senha
  ) {
    return res.status(400).json({
      message: 'Preencha todos os campos obrigatórios.'
    });
  }

  if (!Array.isArray(veiculos) || veiculos.some((veiculo) => (
    !veiculo ||
    typeof veiculo.placa !== 'string' || !veiculo.placa.trim() || veiculo.placa.trim().length > 8 ||
    typeof veiculo.renavam !== 'string' || !veiculo.renavam.trim() || veiculo.renavam.trim().length > 11 ||
    typeof veiculo.marca !== 'string' || !veiculo.marca.trim() || veiculo.marca.trim().length > 100 ||
    typeof veiculo.modelo !== 'string' || !veiculo.modelo.trim() || veiculo.modelo.trim().length > 100 ||
    (veiculo.descricao != null && (typeof veiculo.descricao !== 'string' || veiculo.descricao.length > 1000)) ||
    !Number.isInteger(veiculo.ano) || veiculo.ano < 1900 || veiculo.ano > new Date().getFullYear() + 1
  ))) {
    return res.status(400).json({ message: 'Confira os dados dos veículos informados.' });
  }

  const emailNormalizado = email.trim().toLowerCase();
  const cpfNormalizado = normalizeCpf(cpf);
  const cnpjNormalizado = normalizeCnpj(cnpj);
  if (emailNormalizado.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalizado)) {
    return res.status(422).json({ message: 'Informe um e-mail válido.' });
  }
  if (!isValidCpf(cpfNormalizado)) {
    return res.status(422).json({ message: 'O CPF deve conter 11 números com dígitos verificadores válidos.' });
  }
  if (!isValidCnpj(cnpjNormalizado)) {
    return res.status(422).json({ message: 'O CNPJ deve conter 14 números com dígitos verificadores válidos.' });
  }

  let connection;
  let storedPhoto;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      'SELECT id FROM usuario WHERE email = ?',
      [emailNormalizado]
    );

    if (usuarios.length > 0) {
      await connection.rollback();
      return res.status(409).json({
        message: 'Este e-mail já está cadastrado.'
      });
    }

    const [cpfs] = await connection.execute('SELECT id FROM motorista WHERE cpf = ? LIMIT 1', [cpfNormalizado]);
    if (cpfs.length > 0 || !(await isCnpjAvailable(connection, cnpjNormalizado))) {
      await connection.rollback();
      return res.status(409).json({
        message: 'CPF ou CNPJ já cadastrado.'
      });
    }

    if (profilePhoto) storedPhoto = await storePrivateImage(profilePhoto, driverPhotoStorageDir, profileImage);

    const senhaHash = await hashPassword(senha);

    const [usuarioResult] = await connection.execute(
      `INSERT INTO usuario (email, senha, tipo_usuario)
       VALUES (?, ?, 'MOTORISTA')`,
      [emailNormalizado, senhaHash]
    );

    const [motoristaResult] = await connection.execute(
      `INSERT INTO motorista (
        usuario_id, nome, cpf, cnpj, telefone, foto_perfil_arquivo
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        usuarioResult.insertId,
        nomeCompleto.trim(),
        cpfNormalizado,
        cnpjNormalizado,
        telefone?.trim() || null,
        storedPhoto?.filename || null
      ]
    );

    for (const veiculo of veiculos) {
      await connection.execute(
        `INSERT INTO veiculo (motorista_id, placa, renavam, marca, modelo, descricao, ano)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [motoristaResult.insertId, veiculo.placa.trim(), veiculo.renavam.trim(),
          veiculo.marca.trim(), veiculo.modelo.trim(), veiculo.descricao?.trim() || null, veiculo.ano]
      );
    }

    await connection.commit();

    return res.status(201).json({
      data: {
        usuario: {
          id: usuarioResult.insertId,
          tipoUsuario: 'MOTORISTA'
        },
        motorista: {
          id: motoristaResult.insertId,
          fotoDisponivel: Boolean(storedPhoto)
        }
      }
    });

  } catch (error) {
    if (connection) await connection.rollback();
    if (storedPhoto) await removePrivateFile(storedPhoto.path).catch(() => {});

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'E-mail, CPF, CNPJ, placa ou RENAVAM já cadastrado.'
      });
    }

    console.error('Erro ao cadastrar motorista:', error.message);

    return res.status(500).json({
      message: 'Não foi possível realizar o cadastro.'
    });

  } finally {
    if (connection) connection.release();
  }
});

// Login
app.post('/api/v1/auth/login', loginLimiter, async (req, res) => {
  const { email, senha } = req.body;

  if (
    typeof email !== 'string' || !email.trim() ||
    typeof senha !== 'string' || !senha
  ) {
    return res.status(400).json({
      message: 'Informe o e-mail e a senha.'
    });
  }

  try {
    const [usuarios] = await pool.execute(
      `SELECT id, email, senha, tipo_usuario, status
       FROM usuario
       WHERE email = ?
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    if (usuarios.length === 0) {
      return res.status(401).json({
        message: 'E-mail ou senha incorretos.'
      });
    }

    const usuario = usuarios[0];

    if (!usuario.status) {
      return res.status(403).json({
        message: 'Esta conta está inativa.'
      });
    }

    const senhaValida = await verifyPassword(senha, usuario.senha);

    if (!senhaValida) {
      return res.status(401).json({
        message: 'E-mail ou senha incorretos.'
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        console.error('Erro ao criar sessão:', error.message);
        return res.status(500).json({
          message: 'Não foi possível iniciar a sessão.'
        });
      }

      req.session.usuario = {
        id: usuario.id,
        email: usuario.email,
        tipoUsuario: usuario.tipo_usuario
      };

      req.session.save((saveError) => {
        if (saveError) {
          console.error('Erro ao salvar sessão:', saveError.message);
          return res.status(500).json({
            message: 'Não foi possível iniciar a sessão.'
          });
        }

        return res.status(200).json({
          data: {
            usuario: req.session.usuario
          }
        });
      });
    });

  } catch (error) {
    console.error('Erro no login:', error.message);

    return res.status(500).json({
      message: 'Não foi possível realizar o login.'
    });
  }
});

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
