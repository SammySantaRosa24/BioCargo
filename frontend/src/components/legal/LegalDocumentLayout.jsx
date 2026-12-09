import Footer from '../Footer.jsx'
import Header from '../Header.jsx'
import '../../styles/landing.css'
import '../../styles/legal-documents.css'

function LegalDocumentLayout({ title, appendix, version, children }) {
  return (
    <>
      <Header />
      <main className="legal-page">
        <article className="legal-document">
          <div className="legal-document__eyebrow">BIOCARGO · DOCUMENTO INSTITUCIONAL</div>
          <h1>{title}</h1>
          <p className="legal-document__source">{appendix} do Relatório Final Revisado · Versão {version}</p>
          <div className="legal-document__content">{children}</div>
          <aside className="legal-pending" aria-label="Campos institucionais pendentes">
            <strong>Informações institucionais pendentes</strong>
            <p>A identificação do controlador ou operador e a data de vigência ainda precisam ser definidas antes da disponibilização pública.</p>
          </aside>
        </article>
      </main>
      <Footer />
    </>
  )
}

export default LegalDocumentLayout
