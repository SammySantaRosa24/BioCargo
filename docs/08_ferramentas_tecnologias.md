# Atividade 15 — Ferramentas e tecnologias utilizadas

## Introdução

Este documento relaciona e justifica as ferramentas, linguagens, bibliotecas e frameworks identificados no projeto BioCargo, desde o apoio ao desenvolvimento até a implementação do sistema. Foram consultados os manifests e lockfiles do frontend e backend, arquivos de configuração, scripts, estrutura do repositório, testes, README, documentação técnica, histórico Git e informações já observadas nesta colaboração.

As versões declaradas são as faixas dos `package.json`; as instaladas são as encontradas nos diretórios de cada projeto. Ferramentas sem evidência suficiente estão marcadas como **pendentes de confirmação**. Menções a opções que poderiam ser adotadas não significam que tenham sido utilizadas.

## 1. Para desenvolver o projeto

### Reuniões e alinhamento da equipe

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| WhatsApp | Não informada | Comunicação cotidiana e alinhamento da equipe. | Utilizado, conforme confirmação do responsável. |
| Microsoft Teams | Não informada | Reuniões, comunicação e alinhamento da equipe. | Utilizado, conforme confirmação do responsável. |

### Gerenciamento do projeto

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| Sistema de gerenciamento de tarefas ou projeto | Não identificado | Não há evidência suficiente de uma plataforma usada para distribuir atividades, acompanhar prazos ou organizar o trabalho da equipe. | Pendente de confirmação do responsável. |
| Git e GitHub | Git: versão não registrada no documento; plataforma GitHub sem versão aplicável | O histórico Git registra alterações do projeto, e o remoto `origin` está configurado para GitHub. São utilizados para versionar e compartilhar o código. O repositório não comprova que GitHub tenha sido usado como quadro de tarefas. | Utilizados para versionamento; outras finalidades não confirmadas. |

### Documentação e gerenciamento de requisitos e histórias de usuário

| Ferramenta ou recurso | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| Markdown em arquivos do repositório | Não aplicável | Registrar arquitetura, contratos de API, dados, relacionamentos e orientações técnicas em arquivos revisáveis junto ao projeto. Evidências incluem `README.md`, `docs/` e `database/`. | Utilizado para documentação técnica. |
| Ferramenta dedicada a requisitos e histórias de usuário | Não identificada | Os documentos disponíveis apresentam requisitos e escopo técnico, mas não comprovam uso de software específico para manter backlog ou histórias de usuário. | Pendente de confirmação do responsável. |

### Preparação de slides

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| Microsoft PowerPoint | Não informada | Preparação dos slides da apresentação do projeto. | Utilizado, conforme confirmação do responsável. |

### Gravação e edição de vídeo de demonstração

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| OBS Studio | Não informada | Ferramenta definida para gravar individualmente a demonstração do sistema. | Planejado/definido; ainda não utilizado efetivamente. |

### Documentação do projeto

| Ferramenta ou recurso | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| Visual Studio Code | Não informada | Editar o código-fonte e elaborar documentação técnica em Markdown. | Utilizado, conforme confirmação do responsável. |
| Markdown e Git | Markdown: não aplicável; versão do Git não registrada | Manter documentação textual no repositório e acompanhar alterações junto com o código. Os arquivos existentes incluem arquitetura, API, banco e funcionalidades administrativas. | Utilizados, conforme os arquivos e histórico do repositório. |

### Inteligência artificial no desenvolvimento do projeto

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| OpenAI Codex | Versão/modelo específico não confirmado | Apoio à leitura e análise do código, implementação de ajustes de frontend solicitados, revisão técnica e produção/atualização da documentação. O responsável define o escopo e pode revisar e validar os resultados. | Uso confirmado nesta colaboração. O histórico anterior ao trabalho observado aqui não permite atribuir outras atividades ou ferramentas de IA. |

## 2. Para implementação do sistema

### Prototipação

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| Plataforma específica de prototipação | Não aplicável | Não foi utilizada ferramenta específica de prototipação no projeto. | Não utilizada, conforme confirmação do responsável. |

### Frontend

| Ferramenta/tecnologia | Versão declarada | Instalada neste ambiente | Finalidade e justificativa |
|---|---:|---:|---|
| JavaScript e JSX | Não aplicável | Não aplicável | Implementar lógica, componentes e páginas interativas do navegador. |
| React | `^19.3.1` | `19.3.1` | Construir a interface por componentes reutilizáveis. |
| React DOM | `^19.3.1` | `19.3.1` | Renderizar a aplicação React no navegador. |
| React Router DOM | `^7.18.5` | `7.18.5` | Declarar e navegar entre páginas públicas e áreas autenticadas. |
| Vite | `^8.3.5` | `8.3.5` | Executar servidor de desenvolvimento e gerar build do frontend. |
| `@vitejs/plugin-react` | `^6.1.2` | `6.1.2` | Integrar suporte a React e JSX no Vite. |
| CSS próprio | Não aplicável | Não aplicável | Definir estilos e comportamento responsivo sem framework CSS declarado no manifest. |

Os manifests e lockfile do frontend são a evidência das dependências e versões. `frontend/vite.config.js` confirma a configuração do plugin React e do proxy de desenvolvimento para `/api`.

### Backend

| Ferramenta/tecnologia | Versão declarada | Instalada neste ambiente | Finalidade e justificativa |
|---|---:|---:|---|
| Node.js | Requisito no README: `^20.19.0` ou `>=22.12.0` | `22.21.1` | Executar a API e scripts JavaScript. A faixa declarada decorre do requisito do Vite no projeto; o ambiente inspecionado atende a esse requisito. |
| npm | Sem versão fixada nos manifests | `10.9.4` | Instalar dependências e executar scripts definidos nos manifests. |
| JavaScript (ES modules) | Não aplicável | Não aplicável | Implementar rotas, validações, autenticação e regras da aplicação. |
| Express | `^5.3.0` | `5.3.0` | Implementar a API HTTP e organizar middleware e handlers. |
| `mysql2` | `^3.24.6` | `3.24.6` | Conectar a API ao MySQL por pool e consultas parametrizadas. |
| `express-session` | `^1.19.0` | `1.19.0` | Gerenciar sessões HTTP de autenticação. |
| `express-mysql-session` | `^3.0.3` | `3.0.3` | Persistir sessões no MySQL. |
| `cors` | `^2.8.6` | `2.8.6` | Configurar origens permitidas para chamadas à API. |
| `dotenv` | `^18.0.9` | `18.0.9` | Carregar configuração do backend a partir do ambiente e arquivo local `.env`. |

`backend/package.json`, `backend/package-lock.json`, `backend/src/server.js` e `backend/src/config/database.js` comprovam as dependências e a configuração. Não há framework CSS ou ferramenta adicional de frontend declarada como dependência do projeto.

### Banco de dados

| Ferramenta/tecnologia | Versão declarada | Instalada/confirmada | Finalidade e justificativa |
|---|---|---|---|
| MySQL | MySQL 8 requerido pela documentação do projeto | A versão exata do servidor local não foi confirmada nesta verificação | Persistir contas, perfis, veículos, demandas, interesses, comprovantes e sessões. O schema e as migrations estão versionados em `database/`; o backend acessa o banco via `mysql2`. |
| SQL | Dialeto do schema MySQL | Não aplicável | Definir tabelas, colunas, chaves, índices e migrations. |
| Cliente de administração/consulta MySQL | Não identificado | Não identificado | O README apresenta `mysql -u root -p` como exemplo de execução do schema, mas isso não confirma o uso efetivo desse cliente nem de uma interface gráfica. O comando `mysql` não estava disponível no `PATH` durante esta verificação. |

### Inteligência artificial no desenvolvimento do sistema

| Ferramenta | Versão | Finalidade e justificativa | Situação |
|---|---|---|---|
| OpenAI Codex | Versão/modelo específico não confirmado | Apoio à análise do código e à implementação de alterações de frontend no histórico desta colaboração. A ferramenta também auxilia revisão técnica e documentação; decisões de escopo são fornecidas pelo responsável do projeto. | Uso comprovado nesta colaboração; não há evidência suficiente para descrever o uso de IA em etapas de implementação anteriores. |

### Observações sobre ambiente e publicação

O README, os manifests e as configurações do repositório documentam execução local com Node.js, npm, Vite e MySQL. O histórico do projeto e as informações confirmadas pelo responsável registram publicação do frontend na Vercel e do backend no Render em versões anteriores. A branch de entrega deste documento ainda precisa ser enviada ao GitHub; sua inclusão nela não publica nem atualiza esses serviços.

## Considerações finais

As evidências permitem relacionar com segurança as tecnologias de implementação, os recursos de documentação/versionamento e as ferramentas de teste e build. Permanecem pendentes de confirmação a ferramenta de gerenciamento formal do projeto e de requisitos/histórias de usuário, o uso efetivo do OBS Studio (definido para gravação individual, ainda não utilizado), o cliente de administração MySQL e a versão exata do servidor MySQL. Não foi utilizada plataforma específica de prototipação.
