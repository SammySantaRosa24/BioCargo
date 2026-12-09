export const LEGAL_DOCUMENTS = Object.freeze([
  Object.freeze({
    type: 'TERMOS_DE_USO',
    recordNature: 'ACEITE',
    version: '1.0',
    path: '/termos-de-uso',
    title: 'Termos de Uso',
  }),
  Object.freeze({
    type: 'POLITICA_DE_PRIVACIDADE',
    recordNature: 'CIENCIA',
    version: '1.0',
    path: '/politica-de-privacidade',
    title: 'Política de Privacidade',
  }),
]);

export function hasRequiredLegalAcknowledgement(value) {
  return value === true || value === 'true';
}

export async function recordLegalAcknowledgements(connection, userId, profileType) {
  for (const document of LEGAL_DOCUMENTS) {
    await connection.execute(
      `INSERT INTO aceite_documento (
        usuario_id, tipo_perfil, tipo_documento, natureza_registro, versao_documento
      ) VALUES (?, ?, ?, ?, ?)`,
      [userId, profileType, document.type, document.recordNature, document.version]
    );
  }
}
