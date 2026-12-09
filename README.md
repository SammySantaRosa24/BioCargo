# BioCargo

Plataforma web para conectar empresas a motoristas PJ qualificados para transporte biológico. O repositório contém uma aplicação React 19/Vite, uma API Node.js/Express 5 e o schema MySQL 8.

## Requisitos

- Git.
- Node.js `^20.19.0` ou `>=22.12.0` e npm.
- MySQL Server 8 e cliente `mysql`.

## Clonar

```bash
git clone --branch entrega/bio-cargo-final https://github.com/SammySantaRosa24/BioCargo.git
cd BioCargo
```

A branch `entrega/bio-cargo-final` contém a consolidação acadêmica. Ela ficará disponível pelo comando acima depois que for enviada ao GitHub. Até esse envio, a branch existe somente no ambiente local de preparação e não pode ser obtida por um clone remoto.

## Preparar um MySQL local limpo

Use uma instância MySQL local dedicada ao desenvolvimento. Não aponte o `.env` local para banco de produção. Os comandos abaixo supõem MySQL em `127.0.0.1:3306`.

1. Inicie o MySQL Server 8.
2. Na raiz do repositório, execute o schema **uma única vez em um banco local novo**. Em Bash/Git Bash:

   ```bash
   mysql --host=127.0.0.1 --port=3306 --user=root --password < database/01_schema.sql
   ```

   O cliente solicitará a senha no terminal. No Windows PowerShell, use `cmd /c "mysql --host=127.0.0.1 --port=3306 --user=root --password < database\01_schema.sql"` para que o redirecionamento `<` seja processado pelo `cmd.exe`.

3. Crie um usuário restrito para a API. Entre no cliente MySQL como administrador (`mysql --host=127.0.0.1 --port=3306 --user=root --password`) e execute, substituindo o marcador por uma senha local forte:

   ```sql
   CREATE USER 'biocargo_app'@'127.0.0.1' IDENTIFIED BY 'SUBSTITUA_POR_UMA_SENHA_LOCAL_FORTE';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX
     ON biocargo.* TO 'biocargo_app'@'127.0.0.1';
   ```

   Esses privilégios cobrem as operações da API e a tabela de sessões criada pelo `express-mysql-session`. O usuário da aplicação não precisa de privilégios globais nem de `DROP`.

`database/01_schema.sql` cria o banco `biocargo` e suas oito tabelas de negócio. Ele não é um mecanismo de migração e não deve ser reaplicado sobre uma instalação com dados. Para atualizar um banco existente, revise e aplique somente as migrations versionadas em `database/migrations/`, em ordem, após backup. O backend não executa migrations automaticamente. A tabela operacional `sessions` é criada pelo armazenamento de sessão quando a API inicializa.

Toda instalação que use cadastro com aceite legal deve aplicar `database/migrations/20261208_001_create_legal_acceptance.sql` depois da criação do schema base e antes de usar a API atualizada. Ela cria `aceite_documento` e seus triggers sem alterar dados existentes. A API mantém o health check em HTTP 503 até essa tabela e `sessions` estarem prontas. O schema inicial continua sem essa tabela; a migration versionada também é necessária em bancos novos.

> O script opcional `backend/scripts/startLocalMySql.ps1` apenas reinicia uma instância local pré-inicializada em `.local/mysql-data`, na porta 3307. Esse diretório não é versionado e o script não inicializa dados vazios. A instalação MySQL convencional acima é o caminho portátil para um clone novo.

## Configurar e iniciar o backend

Em um terminal:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Edite `backend/.env` com os dados do MySQL local. Exemplo sem credenciais reais:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=biocargo_app
DB_PASSWORD=SUBSTITUA_PELA_SENHA_LOCAL
DB_NAME=biocargo
NODE_ENV=development
PORT=3000
SESSION_SECRET=SUBSTITUA_POR_UM_SEGREDO_ALEATORIO_LONGO
CORS_ORIGINS=
SESSION_COOKIE_SAME_SITE=lax
SESSION_COOKIE_DOMAIN=
DB_SSL=false
```

`SESSION_SECRET` é obrigatório; gere um valor aleatório próprio e mantenha `.env` fora do Git. `DB_SSL` e `DB_SSL_CA` são opcionais para conexões MySQL que exijam TLS. Os caminhos de uploads podem ser definidos por `UPLOADS_DIR`, `DELIVERY_PROOF_STORAGE_DIR` e `DRIVER_PHOTO_STORAGE_DIR`; vazios, a aplicação usa seus diretórios locais padrão. Em produção, configure origens HTTPS exatas em `CORS_ORIGINS` e cookies seguros no ambiente do provedor.

Inicie a API na pasta `backend`:

```bash
npm run dev
```

O servidor local usa `http://localhost:3000` por padrão. `npm start` inicia a API sem o modo de observação. O health check está em `/api/v1/health`; pode responder temporariamente com HTTP 503 enquanto MySQL, tabelas de negócio ou armazenamento de sessão ainda não estiverem prontos.

## Configurar e iniciar o frontend

Em outro terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Abra a URL exibida pelo Vite (normalmente `http://localhost:5173`). Em desenvolvimento, o proxy do Vite encaminha `/api` para `http://localhost:3000`; não é necessário definir `VITE_API_URL` para esse fluxo. Para uma API hospedada em outra origem, configure `VITE_API_URL` com a origem base do backend, sem acrescentar `/api/v1`.

## Testes, lint e build

Execute cada comando no diretório do respectivo pacote:

```bash
# Backend
cd backend
npm test

# Frontend, em outro terminal ou após concluir o backend
cd frontend
npm test
npm run lint
npm run build
```

`npm run test:mysql` no backend é um teste de integração que exige um banco MySQL configurado para testes. Não o execute apontando para dados importantes ou de produção. O build do frontend gera os arquivos em `frontend/dist`; não existe script de build na raiz do repositório.

## Fluxos disponíveis

O sistema inclui cadastro de empresas e motoristas PJ, login e sessões MySQL, painéis de empresa/motorista/ADMIN, gestão de demandas, propostas/interesses, serviços em andamento, comprovante e histórico. A aceitação de uma proposta muda a demanda para `EM_ANDAMENTO` e recusa as demais propostas pendentes em transação. O motorista contratado conclui o serviço enviando o comprovante. A validação de data passada na criação da demanda é feita no frontend.

O painel ADMIN original em `/admin` exige uma conta `ADMIN`. A área `/admin-demo` é somente leitura: exige uma sessão autenticada e ativa, apresenta dados agregados e listagens minimizadas, e não concede operações administrativas. A API continua responsável pela autorização; esconder um link no frontend não substitui essa proteção.

## Publicação demonstrativa

A configuração de publicação é descrita em [`docs/09_deploy.md`](docs/09_deploy.md). Ela prepara frontend Vercel e serviço Docker Render com MySQL no mesmo container para demonstração. Esse MySQL usa armazenamento efêmero sem disco persistente; os dados podem ser perdidos em suspensão, reinício ou novo deploy. Não use essa configuração para dados de produção ou como substituto de backup.

## Documentação

- [`docs/04_arquitetura_geral.md`](docs/04_arquitetura_geral.md): arquitetura, módulos, autenticação e fluxos.
- [`database/02_dicionario_dados.md`](database/02_dicionario_dados.md): tabelas e colunas do schema.
- [`database/03_relacionamentos.md`](database/03_relacionamentos.md): chaves, cardinalidades e diagrama ER.
- [`docs/08_ferramentas_tecnologias.md`](docs/08_ferramentas_tecnologias.md): ferramentas e tecnologias da atividade acadêmica.
- [`docs/09_deploy.md`](docs/09_deploy.md): configuração e limitações do deploy demonstrativo.
