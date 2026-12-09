import { verifyPassword } from '../utils/passwords.js';

export function createLoginHandler(pool) {
  return async (req, res) => {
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
  };
}
