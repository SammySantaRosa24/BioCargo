import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Brand from '../components/Brand.jsx';
import {
  getCurrentUser,
  getAdminDemoSummary,
  listAdminDemoUsers,
  listAdminDemoDemands,
  logoutUser,
} from '../services/api.js';
import '../styles/company-dashboard.css';
import '../styles/admin-demo.css';

const METRICS = [
  ['empresas', 'Empresas cadastradas'],
  ['motoristas', 'Motoristas cadastrados'],
  ['usuarios', 'Usuários'],
  ['usuariosAtivos', 'Usuários ativos'],
  ['usuariosInativos', 'Usuários inativos'],
  ['demandas', 'Demandas'],
];

const STATUS_LABELS = {
  ABERTA: 'Aberta',
  EM_NEGOCIACAO: 'Em negociação',
  EM_ANDAMENTO: 'Em andamento',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
  EXPIRADA: 'Expirada',
};

function formatDate(value) {
  if (!value) return '—';
  const parts = value.split('-');
  if (parts.length === 3) return parts.reverse().join('/');
  if (parts.length === 2) return parts.reverse().join('/');
  return value;
}

function Pagination({ page, meta, onChange }) {
  const pages = Math.max(1, Math.ceil(meta.total / meta.limit));
  return (
    <div className="admin-demo__pagination">
      <span>{meta.total} registros · página {page} de {pages}</span>
      <div>
        <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</button>
        <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Próxima</button>
      </div>
    </div>
  );
}

export default function AdminDemoPage() {
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState({ data: [], meta: { total: 0, limit: 10 } });
  const [demands, setDemands] = useState({ data: [], meta: { total: 0, limit: 10 } });
  const [userPage, setUserPage] = useState(1);
  const [demandPage, setDemandPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((current) => { if (active) setUser(current); })
      .catch((requestError) => {
        if (!active) return;
        if (/autenticad|sess/i.test(requestError.message)) {
          navigate('/login', { replace: true });
        } else {
          setError(requestError.message);
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [navigate]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const [nextSummary, nextUsers, nextDemands] = await Promise.all([
        getAdminDemoSummary(),
        listAdminDemoUsers({ page: userPage, limit: 10 }),
        listAdminDemoDemands({ page: demandPage, limit: 10 }),
      ]);
      setSummary(nextSummary);
      setUsers(nextUsers);
      setDemands(nextDemands);
    } catch (requestError) {
      setSummary(null);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [demandPage, user, userPage]);

  // Load current database-backed data when the authenticated user or page changes.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  async function logout() {
    setLoggingOut(true);
    try {
      await logoutUser();
      navigate('/login', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
      setLoggingOut(false);
    }
  }

  const backPath = user?.tipoUsuario === 'MOTORISTA' ? '/motorista' : '/empresa';
  const statusEntries = Object.entries(summary?.demandasPorStatus || {});
  const demandTotal = Math.max(1, Number(summary?.demandas || 0));

  return (
    <div className="company-app">
      <aside className="company-sidebar">
        <Brand />
        <span className="company-sidebar__label">VISUALIZAÇÃO</span>
        <nav aria-label="Navegação da demonstração">
          <Link to={backPath}>Voltar ao meu painel</Link>
          <Link to="/">Voltar ao site</Link>
        </nav>
        <div className="company-sidebar__account">
          <span>Sessão autenticada</span>
          <button type="button" onClick={logout} disabled={loggingOut}>
            {loggingOut ? 'Saindo...' : 'Sair da conta'}
          </button>
        </div>
      </aside>

      <main className="company-main">
        <div className="dashboard-content admin-demo">
          <header className="admin-demo__heading">
            <div>
              <span className="dashboard-eyebrow">BIOCARGO</span>
              <h1>Painel demonstrativo</h1>
              <p>PAINEL ADMINISTRATIVO — VISUALIZAÇÃO DEMONSTRATIVA — SOMENTE LEITURA</p>
            </div>
            <button className="dashboard-button dashboard-button--secondary" type="button" onClick={load} disabled={loading}>
              Atualizar dados
            </button>
          </header>

          {error && <div className="dashboard-alert" role="alert">{error}</div>}
          {loading && <div className="dashboard-state" role="status">Carregando dados atuais...</div>}

          {summary && <>
            <section className="admin-demo__metrics" aria-label="Indicadores atuais">
              {METRICS.map(([key, label]) => (
                <article className="dashboard-metric" key={key}>
                  <span>{label}</span>
                  <strong>{Number(summary[key] || 0).toLocaleString('pt-BR')}</strong>
                </article>
              ))}
            </section>

            <section className="admin-demo__section" aria-labelledby="admin-demo-status-heading">
              <div className="dashboard-section__heading">
                <h2 id="admin-demo-status-heading">Demandas por status</h2>
                <span>{Number(summary.demandas || 0).toLocaleString('pt-BR')} no total</span>
              </div>
              <div className="admin-demo__status-list">
                {statusEntries.map(([status, count]) => {
                  const value = Number(count || 0);
                  const percent = Math.min(100, (value / demandTotal) * 100);
                  return (
                    <div className="admin-demo__status" key={status}>
                      <div><span>{STATUS_LABELS[status] || status}</span><strong>{value}</strong></div>
                      <div className="admin-demo__bar" role="img" aria-label={(STATUS_LABELS[status] || status) + ': ' + value + ' demandas'}>
                        <span style={{ width: String(percent) + '%' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="admin-demo__section" aria-labelledby="admin-demo-users-heading">
              <div className="dashboard-section__heading">
                <h2 id="admin-demo-users-heading">Usuários cadastrados</h2>
                <span>Dados pessoais omitidos</span>
              </div>
              <div className="admin-demo__table-wrap">
                <table className="admin-demo__table">
                  <thead><tr><th>Referência</th><th>Perfil</th><th>Situação</th><th>Mês de cadastro</th></tr></thead>
                  <tbody>
                    {users.data.map((account) => (
                      <tr key={account.rotulo}>
                        <td>{account.rotulo}</td>
                        <td>{account.tipoUsuario}</td>
                        <td><span className={account.ativo ? 'admin-demo__active' : 'admin-demo__inactive'}>{account.ativo ? 'Ativo' : 'Inativo'}</span></td>
                        <td>{formatDate(account.mesCadastro)}</td>
                      </tr>
                    ))}
                    {!users.data.length && <tr><td colSpan="4">Nenhum usuário nesta página.</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination page={userPage} meta={users.meta} onChange={setUserPage} />
            </section>

            <section className="admin-demo__section" aria-labelledby="admin-demo-demands-heading">
              <div className="dashboard-section__heading">
                <h2 id="admin-demo-demands-heading">Demandas cadastradas</h2>
                <span>Detalhes operacionais sensíveis omitidos</span>
              </div>
              <div className="admin-demo__table-wrap">
                <table className="admin-demo__table">
                  <thead><tr><th>Referência</th><th>Status</th><th>Data do transporte</th><th>Detalhes permitidos</th></tr></thead>
                  <tbody>
                    {demands.data.map((demand) => (
                      <tr key={demand.rotulo}>
                        <td>{demand.rotulo}</td>
                        <td>{STATUS_LABELS[demand.status] || demand.status}</td>
                        <td>{formatDate(demand.dataTransporte)}</td>
                        <td>
                          <details className="admin-demo__details">
                            <summary>Ver detalhes</summary>
                            <dl>
                              <div><dt>Status</dt><dd>{STATUS_LABELS[demand.status] || demand.status}</dd></div>
                              <div><dt>Porte</dt><dd>{demand.porte}</dd></div>
                              <div><dt>Data do transporte</dt><dd>{formatDate(demand.dataTransporte)}</dd></div>
                              <div><dt>Mês de cadastro</dt><dd>{formatDate(demand.mesCriacao)}</dd></div>
                            </dl>
                          </details>
                        </td>
                      </tr>
                    ))}
                    {!demands.data.length && <tr><td colSpan="4">Nenhuma demanda nesta página.</td></tr>}
                  </tbody>
                </table>
              </div>
              <Pagination page={demandPage} meta={demands.meta} onChange={setDemandPage} />
            </section>
          </>}
        </div>
      </main>
    </div>
  );
}
