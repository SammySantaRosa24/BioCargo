import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

async function renderViteModule(modulePath, exportName = 'default') {
  const server = await createServer({
    configFile: 'vite.config.js',
    server: { middlewareMode: true },
    appType: 'custom',
  });
  try {
    const loaded = await server.ssrLoadModule(modulePath);
    return renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(loaded[exportName])));
  } finally {
    await server.close();
  }
}

test('public legal pages render the source appendices, contact address and pending institution fields', async () => {
  const terms = await renderViteModule('/src/pages/TermsOfUsePage.jsx');
  const privacy = await renderViteModule('/src/pages/PrivacyPolicyPage.jsx');
  assert.match(terms, /Termos de Uso/);
  assert.match(terms, /Apêndice A/);
  assert.match(terms, /samy\.fsrosa@senacsp\.edu\.br/);
  assert.match(terms, /PENDENTE DE DEFINIÇÃO/);
  assert.match(privacy, /Política de Privacidade/);
  assert.match(privacy, /Apêndice B/);
  assert.match(privacy, /Controlador:/);
  assert.match(privacy, /PENDENTE DE DEFINIÇÃO/);
});

test('both registration forms render one required checkbox with working links to both public documents', async () => {
  const company = await renderViteModule('/src/components/auth/forms/CompanyRegistrationForm.jsx');
  const driver = await renderViteModule('/src/components/auth/forms/DriverRegistrationForm.jsx');
  for (const markup of [company, driver]) {
    assert.match(markup, /name="aceiteLegal"/);
    assert.match(markup, /type="checkbox"/);
    assert.match(markup, /required=""/);
    assert.match(markup, /href="\/termos-de-uso"/);
    assert.match(markup, /href="\/politica-de-privacidade"/);
  }
});
