# Arquitetura geral — BioCargo

Este documento descreve a arquitetura presente no código do repositório. Rotas e contratos HTTP detalhados estão em [`05_contrato_api_endpoints.md`](./05_contrato_api_endpoints.md) e [`07_admin_fotos_conclusao.md`](./07_admin_fotos_conclusao.md); o esquema e seus relacionamentos estão em [`../database/01_schema.sql`](../database/01_schema.sql), [`../database/02_dicionario_dados.md`](../database/02_dicionario_dados.md) e [`../database/03_relacionamentos.md`](../database/03_relacionamentos.md).

## 1. Visão geral do BioCargo

BioCargo é uma aplicação web que conecta empresas que solicitam transportes biológicos a motoristas PJ. O sistema oferece áreas para empresas, motoristas e administradores. O navegador executa o frontend React, que consome uma API HTTP em Node.js e Express. A API aplica autenticação e regras de acesso e é a única parte da aplicação que se conecta ao MySQL.

O repositório inclui código, instruções de execução local e configuração demonstrativa para Vercel/Render. Versões anteriores do frontend e backend foram publicadas nesses provedores; esta branch de consolidação não foi publicada.

## 2. Objetivo e limites da arquitetura

A arquitetura organiza a interface, a API e a persistência como partes de uma aplicação única. O frontend é responsável por apresentar as páginas, coletar dados e chamar a API. O backend valida as requisições, verifica sessão, perfil e propriedade dos registros, executa as operações e retorna respostas JSON ou arquivos autorizados. O MySQL armazena os dados relacionais e as sessões.

O código não está organizado em microserviços nem em camadas independentes de controllers, services e repositories. Os módulos de rota contêm handlers HTTP, validações e consultas SQL. `server.js` configura o Express, sessão, CORS e rotas, além de manter os handlers de autenticação e cadastro.

## 3. Tecnologias utilizadas e versões declaradas

As versões abaixo são as faixas declaradas nos manifests, não uma afirmação sobre versões instaladas em qualquer ambiente:

| Parte | Tecnologia | Versão declarada |
|---|---|---|
| Frontend | React e React DOM | `^19.3.1` |
| Frontend | React Router DOM | `^7.18.5` |
| Frontend | Vite | `^8.3.5` |
| Frontend | `@vitejs/plugin-react` | `^6.1.2` |
| Frontend | Oxlint | `^1.89.0` |
| Backend | Express | `^5.3.0` |
| Backend | `mysql2` | `^3.24.6` |
| Backend | `express-session` | `^1.19.0` |
| Backend | `express-mysql-session` | `^3.0.3` |
| Backend | CORS | `^2.8.6` |
| Backend | dotenv | `^18.0.9` |
| Persistência | MySQL | MySQL 8, conforme README e schema |

Frontend e backend usam JavaScript com módulos ES. Os estilos do frontend são CSS. O requisito de Node.js para o Vite 8 indicado no README é `^20.19.0` ou `>=22.12.0`; o projeto não fixa uma versão única do Node.js.

## 4. Arquitetura geral: frontend, backend e banco de dados

```mermaid
flowchart LR
    Pessoa[Pessoa usuária] --> Browser[Navegador]
    Browser --> React[Frontend React / Vite]
    React -->|HTTP, JSON, cookie de sessão| Express[API Express / Node.js]
    Express -->|mysql2 / SQL parametrizado| MySQL[(MySQL 8)]
    Express -->|arquivos privados autorizados| Storage[Armazenamento local privado]
```

O armazenamento local privado é usado para imagens de perfil de motoristas e comprovantes de entrega. O banco guarda identificadores e metadados desses arquivos; a API controla seu acesso. A localização pode ser configurada pelas variáveis de ambiente documentadas no `.env.example` e no documento de funcionalidades administrativas.

## 5. Estrutura atual de pastas e responsabilidades

### Frontend

```text
frontend/src/
├── components/       # componentes de autenticação, layout e painéis
├── pages/            # páginas públicas, de empresa, motorista e administração
├── routes/           # rotas declaradas com React Router
├── services/         # cliente HTTP para a API
├── styles/           # folhas CSS por áreas da interface
├── utils/            # validações e utilitários compartilhados
├── App.jsx
└── main.jsx
```

`components/` contém layouts e elementos reutilizados; `pages/` implementa as telas; `routes/AppRoutes.jsx` declara os caminhos; `services/api.js` centraliza chamadas HTTP; `styles/` e `utils/` organizam estilos e funções auxiliares.

### Backend

```text
backend/src/
├── config/database.js          # pool mysql2
├── middleware/authorization.js # valida sessão e tipo de usuário
├── routes/                     # handlers e consultas por domínio
├── seeds/                      # dados locais de teste
├── utils/                      # documentos, senhas, validação e arquivos
└── server.js                   # Express, sessão, CORS e autenticação/cadastro
```

Os arquivos de `routes/` agrupam operações de perfis, veículos, qualificações, busca, interesses, demandas, entrega, fotos e administração. Essas rotas implementam diretamente os handlers e operações SQL; não há diretórios de controllers, services ou repositories no código atual.

### Banco e documentação

`database/01_schema.sql` representa o esquema completo para criação do banco. `database/migrations/` contém alterações incrementais destinadas a bancos já existentes. As demais referências técnicas ficam em `docs/` e nos documentos do diretório `database/`.

## 6. Rotas públicas e áreas autenticadas

As rotas do frontend estão declaradas em `frontend/src/routes/AppRoutes.jsx`.

| Área | Rotas |
|---|---|
| Pública | `/`, `/empresas`, `/motoristas-pj`, `/login`, `/cadastro`, `/cadastro/empresa`, `/cadastro/motorista` |
| Empresa | `/empresa`, `/empresa/demandas/nova`, `/empresa/demandas/:id`, `/empresa/motoristas` |
| Motorista | `/motorista`, `/motorista/perfil` |
| Administrador | `/admin`, `/admin/usuarios`, `/admin/usuarios/:id`, `/admin/demandas`, `/admin/demandas/:id` |
| Visualização demonstrativa | `/admin-demo` (sessão autenticada e ativa; somente leitura) |

Os layouts dos painéis consultam a sessão e direcionam usuários conforme autenticação e tipo de conta. Essa navegação no frontend organiza a experiência; a autorização efetiva das operações protegidas também é verificada pelo backend.

## 7. Painéis e funcionalidades de empresa, motorista e administrador

- **Empresa:** painel com resumo e lista de demandas; criação, visualização, edição e cancelamento conforme o estado da demanda; pesquisa de motoristas e consulta das manifestações recebidas. As operações são realizadas pela API com dados da conta autenticada.
- **Motorista:** painel com demandas disponíveis, serviços e histórico; envio e consulta de manifestações de interesse; visualização/edição do perfil, disponibilidade e foto; conclusão de serviço aceito com comprovante.
- **Administrador:** painel de resumo; listagem e consulta de usuários; ativação/inativação administrativa de contas; listagem e consulta de demandas. A interface utiliza endpoints que exigem conta `ADMIN`.

O painel ADMIN original continua exigindo o tipo `ADMIN`. A página separada `/admin-demo` permite que qualquer usuário autenticado e ativo consulte indicadores e listagens minimizadas em modo somente leitura; a autorização e a minimização de campos são aplicadas também pela API em `routes/adminDemoRoutes.js`. Ela não altera permissões nem substitui o painel administrativo original. As telas e operações disponíveis podem ser conferidas em `frontend/src/pages/` e `frontend/src/components/`. As regras permitidas para cada transição permanecem no backend e estão detalhadas no contrato da API.

## 8. Organização dos módulos e endpoints da API

A API é montada sob `/api/v1`. O `server.js` registra os módulos abaixo; os caminhos e formatos completos devem ser consultados nos documentos de contrato.

| Módulo | Arquivo | Operações principais |
|---|---|---|
| Autenticação e cadastro | `server.js` | cadastro de empresa/motorista, login, sessão atual, logout e health check |
| Perfis | `routes/profileRoutes.js` | consultar e atualizar perfis próprios de empresa e motorista |
| Veículos | `routes/vehicleRoutes.js` | cadastrar, consultar, editar dados e disponibilidade |
| Qualificações | `routes/qualificationRoutes.js` | cadastrar, consultar e atualizar qualificações do motorista |
| Busca | `routes/searchRoutes.js` | buscar motoristas para empresas com filtros e paginação |
| Interesses | `routes/interestRoutes.js` | criar e consultar interesses, responder, cancelar e processar expiração |
| Demandas | `routes/demandRoutes.js` | criar, listar, consultar, editar e cancelar demandas; listar/apresentar interesse em demandas |
| Entrega | `routes/deliveryRoutes.js` | listar serviços, registrar conclusão e consultar comprovante autorizado |
| Fotos | `routes/driverPhotoRoutes.js` | consultar, enviar e exibir fotos de perfil conforme autorização |
| Administração | `routes/adminRoutes.js` | resumo, consulta de usuários e demandas e alteração de status da conta |
| Painel demonstrativo | `routes/adminDemoRoutes.js` | indicadores e listagens minimizadas, somente leitura, para usuários autenticados e ativos |

Os handlers devolvem JSON para operações de dados e mensagens de erro. Uploads de imagem usam requisições multipart tratadas pelos utilitários locais do backend. O endpoint de arquivo não equivale a um diretório público: a API valida autorização antes de entregar imagens privadas.

## 9. Autenticação, sessões, cookies e controle de acesso

O login valida credenciais e cria uma sessão usando `express-session`, com `express-mysql-session` como armazenamento MySQL. A sessão usa o cookie `biocargo.sid`, marcado `httpOnly`, com validade de 24 horas; `secure` é habilitado em produção e `sameSite` usa `lax` localmente e `none` por padrão em produção, podendo ser configurado por variável de ambiente. `SESSION_SECRET` precisa estar configurado para iniciar a API. CORS aceita origens exatas de `CORS_ORIGINS` e permite credenciais.

O middleware `requireAuthenticatedUser` verifica a sessão e consulta o usuário no banco em cada operação protegida. Ele rejeita contas inexistentes ou inativas e pode restringir o acesso a tipos como `EMPRESA`, `MOTORISTA` e `ADMIN`. Os handlers também validam propriedade e estado dos registros, por exemplo, para impedir acesso a demandas ou veículos de outra conta. A inativação administrativa invalida sessões associadas à conta.

As rotas do frontend oferecem navegação condicional por sessão, mas não substituem as verificações do servidor. O cadastro público não cria contas `ADMIN`; o repositório oferece scripts para ambiente local e um procedimento de provisionamento administrativo.

## 10. Comunicação entre React, Express e MySQL

1. Uma página React coleta os dados e chama funções de `frontend/src/services/api.js`.
2. O cliente envia uma requisição HTTP para `/api/v1`, incluindo credenciais de sessão quando necessário. Durante o desenvolvimento, o proxy do Vite encaminha `/api` para `http://localhost:3000`.
3. O Express executa middlewares de JSON, CORS e sessão e encaminha a requisição ao handler correspondente.
4. O handler valida campos, sessão, perfil, propriedade e transições; quando necessário, usa transação para agrupar operações relacionadas.
5. `mysql2` envia consultas parametrizadas ao MySQL através do pool definido em `config/database.js`.
6. O Express retorna o resultado ou erro à interface. Conteúdo privado de comprovantes e fotos é entregue por rotas autenticadas autorizadas.

O frontend não acessa o MySQL diretamente. As variáveis de configuração do banco e da sessão são fornecidas ao backend pelo ambiente, não pela aplicação React.

## 11. Modelo de dados e relacionamentos

O schema contém oito tabelas de domínio: `usuario`, `empresa`, `motorista`, `qualificacao`, `veiculo`, `demanda`, `interesse` e `comprovante_entrega`. O armazenamento de sessão mantém também a tabela operacional `sessions`, gerenciada pela biblioteca de sessão; ela não aparece como tabela de domínio em `01_schema.sql`.

A migration `20261208_001_create_legal_acceptance.sql` adiciona `aceite_documento` para manter os aceites e ciências legais em registros separados, ligados ao usuário. Ela não altera `01_schema.sql` nem migra dados existentes. O startup considera essa tabela obrigatória; em instalações existentes, aplique a migration antes de iniciar a versão que a requer.

Relações centrais declaradas por chaves estrangeiras: usuário–empresa e usuário–motorista; motorista–qualificação e motorista–veículo; empresa–demanda; empresa, motorista, veículo e demanda–interesse; demanda, interesse e motorista–comprovante. `interesse.demanda_id` e `interesse.veiculo_id` aceitam `NULL`; o comprovante tem referências únicas para demanda e interesse, permitindo no máximo um registro de conclusão por cada um.

O MySQL garante chaves, nulabilidade, valores enumerados, índices e restrições `UNIQUE` definidos no schema. Não garante, por exemplo, que um veículo associado ao interesse pertença ao mesmo motorista, que o usuário tenha o tipo correspondente ao perfil ou que transições de status sejam autorizadas. Essas verificações são feitas pelos handlers do backend. Consulte [`02_dicionario_dados.md`](../database/02_dicionario_dados.md) e [`03_relacionamentos.md`](../database/03_relacionamentos.md); divergências entre esses documentos e o schema devem ser resolvidas tomando o SQL e o código atual como referência.

## 12. Principais fluxos funcionais

### Cadastro e autenticação

Empresa ou motorista preenche o formulário correspondente. A API valida os dados, armazena a senha com `scrypt` e grava usuário e perfil em transação. No login, e-mail e senha são verificados e uma sessão persistida no MySQL é criada. `GET /api/v1/auth/me` informa a identidade autenticada; logout destrói a sessão e limpa o cookie.

### Criação e gerenciamento de demandas

Uma empresa autenticada cria uma demanda associada ao seu perfil. O painel consulta resumo, listas e detalhes, e permite editar demandas abertas ou cancelar conforme as regras de estado. Motoristas autenticados consultam demandas disponíveis. A API aplica validação de campos, propriedade da empresa e transições permitidas.

### Busca de motoristas

Uma empresa autenticada consulta motoristas disponíveis e ativos, com filtros de busca relacionados a veículos e qualificações. A API pagina os resultados e restringe os dados retornados.

### Manifestação de interesse

Um motorista autenticado pode manifestar interesse em uma demanda disponível, opcionalmente indicando veículo próprio elegível. A API verifica disponibilidade e propriedade, impede manifestações ativas duplicadas para a mesma demanda/motorista e registra prazo de resposta.

### Aceitação e rejeição de interesses

A empresa analisa as propostas de motoristas e pode recusar uma proposta individualmente ou aceitar uma proposta para contratar o motorista. A aceitação é executada em transação: o interesse escolhido passa a `ACEITO`, os demais interesses `PENDENTE` da demanda passam a `RECUSADO` e a demanda muda automaticamente para `EM_ANDAMENTO`. A API protege contra aceitações concorrentes. O motorista visualiza separadamente seus estados `PENDENTE`, `ACEITO` e `RECUSADO`; propostas recusadas não são tratadas como serviços contratados. O status legado `EM_NEGOCIACAO` pode permanecer no banco para compatibilidade/histórico, mas a interface não oferece ação manual de negociação. Interesses pendentes também podem expirar conforme o worker do backend.

### Conclusão de transporte e comprovante de entrega

O motorista responsável por interesse aceito e demanda em andamento envia uma imagem JPG ou PNG, data e horário da entrega, nome do recebedor e observações. O backend valida os dados e arquivo, salva a imagem em armazenamento privado e registra metadados em `comprovante_entrega` em conjunto com a finalização da demanda. A consulta do comprovante exige autorização.

### Administração e gerenciamento de usuários

O painel administrativo consulta indicadores, usuários e demandas. Uma conta `ADMIN` pode consultar detalhes e alterar o status de usuários. A inativação bloqueia acessos posteriores e invalida as sessões persistidas da conta.

### Fotos de perfil dos motoristas

O motorista pode enviar ou consultar sua foto de perfil. O backend valida e guarda o arquivo fora do conteúdo estático e entrega a imagem por endpoint. A consulta por outros perfis depende das regras de autorização da rota, incluindo a relação do solicitante com o motorista.

## 13. Configuração e execução local

O README contém o passo a passo completo. Em resumo, são necessários Node.js compatível com Vite 8, npm e MySQL 8. Crie `backend/.env` a partir de `backend/.env.example`, configure conexão MySQL e `SESSION_SECRET`; em produção, defina também a allowlist `CORS_ORIGINS` e as opções de cookie HTTPS. Para um banco local novo, execute o schema uma vez; para um banco existente, aplique somente as migrations pertinentes.

Na pasta `backend/`, execute `npm ci` e `npm run dev` (API na porta 3000 por padrão). Em outro terminal, na pasta `frontend/`, execute `npm ci` e `npm run dev`; o Vite informa o endereço local e encaminha `/api` ao backend. Não compartilhe o arquivo `.env` nem utilize o script inicial de schema como migração de uma base com dados a preservar.

## 14. Limitações técnicas conhecidas

- Handlers HTTP, validações, regras e SQL estão próximos nos módulos de rota; não há separação atual em controllers, services e repositories.
- As sessões têm duração configurada de 24 horas; uma política de renovação além desse prazo não está documentada como implementada.
- CORS permite origens listadas em `CORS_ORIGINS`. Uma implantação cross-site requer configuração de cookie e proteção CSRF apropriadas ao ambiente; este documento não afirma que tal implantação esteja configurada.
- Fotos e comprovantes usam armazenamento privado local, cuja persistência, backup e compartilhamento entre instâncias precisam ser considerados caso a infraestrutura mude.
- A data da demanda é validada no backend quanto ao formato e validade, mas não há regra no handler para rejeitar data passada. A restrição atual no formulário é validação de frontend e pode ser contornada por chamadas diretas à API.
- As restrições SQL entre tabelas não garantem todas as regras de domínio; autorização, propriedade e transições dependem da aplicação.

## 15. Melhorias futuras

As possibilidades abaixo são propostas de evolução e não componentes ou funcionalidades que este documento considera existentes:

- Separar handlers, regras de domínio e persistência em camadas dedicadas, se o crescimento do sistema justificar essa manutenção.
- Definir política de renovação de sessão, CSRF e configuração de cookies conforme o ambiente de implantação.
- Definir a estratégia de armazenamento durável e compartilhado para fotos e comprovantes se houver mais de uma instância ou mudança do armazenamento local.
- Avaliar se a regra de data futura deve também ser aplicada no servidor, para que a API imponha a mesma regra independentemente do cliente.
- Manter inventários de arquitetura, rotas e banco sincronizados com o código e as migrações.
