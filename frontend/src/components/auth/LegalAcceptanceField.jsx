import { Link } from 'react-router-dom'
import '../../styles/legal-documents.css'

function LegalAcceptanceField({ error }) {
  return (
    <div className="legal-acceptance auth-field--full">
      <input
        id="aceiteLegal"
        name="aceiteLegal"
        type="checkbox"
        value="true"
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'aceiteLegal-error' : undefined}
      />
      <label htmlFor="aceiteLegal">
        Li e aceito os <Link to="/termos-de-uso" target="_blank" rel="noreferrer">Termos de Uso</Link> e confirmo que li a <Link to="/politica-de-privacidade" target="_blank" rel="noreferrer">Política de Privacidade</Link>.
      </label>
      {error && <span id="aceiteLegal-error" className="auth-field__error" role="alert">{error}</span>}
    </div>
  )
}

export default LegalAcceptanceField
