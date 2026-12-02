import test from 'node:test';
import assert from 'node:assert/strict';
import { createCsrfProtection, issueCsrfToken } from '../src/middleware/csrfProtection.js';

function responseMock() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(name, value) { this.headers[name] = value; }
  };
}

function requestMock({ method = 'POST', token, origin, session = { csrfToken: 'a'.repeat(64) } } = {}) {
  const headers = {};
  if (token) headers['x-csrf-token'] = token;
  if (origin) headers.origin = origin;
  return { method, headers, session, get(name) { return headers[name.toLowerCase()]; } };
}

test('issues and persists a session-bound token without cacheable response', async () => {
  const req = { session: { save: (callback) => callback(null) } };
  const res = responseMock();
  let nextError;

  await issueCsrfToken(req, res, (error) => { nextError = error; });

  assert.equal(nextError, undefined);
  assert.match(req.session.csrfToken, /^[a-f0-9]{64}$/);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.body.data.csrfToken, req.session.csrfToken);
});

test('allows safe requests without a CSRF token', () => {
  let continued = false;
  createCsrfProtection()(requestMock({ method: 'GET', session: null }), responseMock(), () => { continued = true; });
  assert.equal(continued, true);
});

test('blocks unsafe requests without a token', () => {
  const res = responseMock();
  createCsrfProtection()(requestMock({ session: {} }), res, () => assert.fail('request should be blocked'));
  assert.equal(res.statusCode, 403);
});

test('allows unsafe requests with the matching session token', () => {
  const token = 'b'.repeat(64);
  let continued = false;
  createCsrfProtection({ allowedOrigins: new Set(['https://app.example.test']) })(
    requestMock({ token, origin: 'https://app.example.test', session: { csrfToken: token } }),
    responseMock(),
    () => { continued = true; }
  );
  assert.equal(continued, true);
});

test('blocks a matching token from an unapproved origin', () => {
  const token = 'c'.repeat(64);
  const res = responseMock();
  createCsrfProtection({ allowedOrigins: new Set(['https://app.example.test']) })(
    requestMock({ token, origin: 'https://attacker.example.test', session: { csrfToken: token } }),
    res,
    () => assert.fail('request should be blocked')
  );
  assert.equal(res.statusCode, 403);
});
