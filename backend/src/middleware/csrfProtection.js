import { randomBytes, timingSafeEqual } from 'node:crypto';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(req, res, next) {
  if (!req.session) return res.status(500).json({ message: 'Sessão indisponível.' });
  if (!req.session.csrfToken) req.session.csrfToken = randomBytes(32).toString('hex');
  req.session.save((error) => {
    if (error) return next(error);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ data: { csrfToken: req.session.csrfToken } });
  });
}

export function createCsrfProtection({ allowedOrigins = null } = {}) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get?.('Origin') || req.headers?.origin;
    if (origin && allowedOrigins && !allowedOrigins.has(origin)) {
      return res.status(403).json({ message: 'Origem não permitida.' });
    }

    const expected = req.session?.csrfToken;
    const supplied = req.get?.('X-CSRF-Token') || req.headers?.['x-csrf-token'];
    if (typeof expected !== 'string' || typeof supplied !== 'string') {
      return res.status(403).json({ message: 'Token de segurança ausente ou inválido. Atualize a página e tente novamente.' });
    }

    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
      return res.status(403).json({ message: 'Token de segurança ausente ou inválido. Atualize a página e tente novamente.' });
    }
    return next();
  };
}
