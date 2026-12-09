import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { resolvePrivateStoragePath } from '../utils/storagePaths.js';
import { isValidCnpj, isValidCpf, normalizeCnpj, normalizeCpf } from '../utils/brazilianDocuments.js';
import { hashPassword } from '../utils/passwords.js';
import { isCnpjAvailable } from '../utils/registrationValidation.js';
import { inspectPrivateImage, optionalMultipartRaw, parseMultipartBody, removePrivateFile, storePrivateImage } from '../utils/privateImages.js';
import { hasRequiredLegalAcknowledgement, recordLegalAcknowledgements } from '../utils/legalAcceptance.js';

export function createRegistrationRouter(pool, {
  driverPhotoStorageDir = resolvePrivateStoragePath('driver-photos', 'DRIVER_PHOTO_STORAGE_DIR'),
  registrationLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Muitas tentativas de cadastro. Tente novamente mais tarde.' }
  })
} = {}) {
  const router = express.Router();
  // Cadastro de empresa
  router.post('/api/v1/auth/register/company', registrationLimiter, async (req, res) => {
    const {
      razaoSocial,
      nomeFantasia,
      cnpj,
      telefone,
      email,
      senha,
      aceiteLegal
    } = req.body;

    if (!hasRequiredLegalAcknowledgement(aceiteLegal)) {
      return res.status(400).json({ message: 'Informe o aceite obrigatorio dos documentos legais.' });
    }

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

      await recordLegalAcknowledgements(connection, usuarioResult.insertId, 'EMPRESA');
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
  router.post('/api/v1/auth/register/driver', registrationLimiter, optionalMultipartRaw('7mb'), async (req, res) => {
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
    const allowedFields = new Set(['nomeCompleto', 'cpf', 'cnpj', 'telefone', 'email', 'senha', 'veiculos', 'fotoPerfil', 'aceiteLegal']);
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
      aceiteLegal,
      veiculos = []
    } = requestBody;

    if (!hasRequiredLegalAcknowledgement(aceiteLegal)) {
      return res.status(400).json({ message: 'Informe o aceite obrigatorio dos documentos legais.' });
    }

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

      await recordLegalAcknowledgements(connection, usuarioResult.insertId, 'MOTORISTA');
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
  return router;
}
