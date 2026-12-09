# Deploy de demonstração do BioCargo

## Arquitetura

- **Frontend:** Vercel, `https://bio-cargo-ten.vercel.app`.
- **Backend e banco:** um único Render Web Service Docker gratuito com Node.js, Express e MySQL 8.0.46.
- **Rede:** Express escuta em `0.0.0.0:$PORT`. MySQL escuta somente em `127.0.0.1:3306` no mesmo container; a porta 3306 não é publicada.
- **Armazenamento:** sem disco persistente. MySQL usa o filesystem efêmero do container; fotos e comprovantes ficam em `/tmp/biocargo-uploads`.
- **Uso previsto:** demonstração curta, com perda de dados aceita. Não é arquitetura de produção.

## Imagem e inicialização

`database/render-mysql/Dockerfile` usa a imagem oficial `mysql:8.0.46` como runtime. A imagem oficial Node 22 é usada no estágio de build das dependências; apenas o runtime Node, os módulos de produção e o código do backend são copiados para a imagem final. O contexto Docker é a raiz do repositório, necessária para incluir backend, schema e configuração MySQL. `.dockerignore` exclui dependências locais, dados `.local`, builds e arquivos `.env`.

Ao iniciar, `database/render-mysql/entrypoint.sh`:

1. Valida as variáveis secretas e exporta `DB_*` para a aplicação, usando `MYSQL_PASSWORD` como senha da conta de aplicação.
2. Inicia em segundo plano o entrypoint oficial da imagem MySQL. Em um datadir vazio, ele cria `biocargo` e `biocargo_app` e executa `database/01_schema.sql` de `/docker-entrypoint-initdb.d`.
3. Inicia `node /app/src/server.js` imediatamente, para que o Express abra `0.0.0.0:$PORT` enquanto MySQL e o schema inicializam.
4. O health check retorna HTTP 503 até haver conexão com MySQL, as oito tabelas de negócio e a tabela `sessions`. As rotas da API também ficam fechadas com 503 durante esse intervalo.
5. Depois que o schema de negócio estiver disponível, o servidor inicializa o `express-mysql-session`; somente após o armazenamento de sessão estar pronto a aplicação marca o health check como saudável e inicia o worker de expiração.
6. Encaminha TERM/INT aos processos e encerra o container quando MySQL ou Express termina.

O script SQL é executado somente pelo mecanismo oficial de primeira inicialização, quando `/var/lib/mysql` está vazio. Ele não é reaplicado a um datadir já inicializado. A perda do filesystem efêmero significa que um novo container provavelmente começará vazio e reconstruirá o schema; os dados de demonstração serão perdidos.

O `express-mysql-session` cria a tabela `sessions` depois que a API inicia. O health check exige as oito tabelas de negócio e `sessions`, além de conseguir consultar o MySQL; ele permanece não saudável até essa tabela operacional estar disponível.

A migration `database/migrations/20261208_001_create_legal_acceptance.sql` adiciona `aceite_documento` e os triggers que impedem alterações nos registros. Aplique-a manualmente com a conta de banco autorizada após a criação do schema base e antes de usar a nova versão da API, tanto em instalações existentes quanto em bancos novos. A API inclui a tabela no readiness check e responderá HTTP 503 até ela existir. Não reaplique o schema inicial para obter essa alteração.

## Memória

O limite total do serviço gratuito é 512 MB. `database/render-mysql/my.cnf` adota um perfil conservador: buffer pool InnoDB de 64 MB, até 10 conexões, Performance Schema desligado e buffers por conexão reduzidos. A aplicação recebe `DB_CONNECTION_LIMIT=5` e `NODE_OPTIONS=--max-old-space-size=128`.

Esses limites são um ponto de partida, não uma garantia contra OOM. Memória nativa do MySQL e Node, buffers de upload, consultas concorrentes e o próprio sistema compartilham os 512 MB. Para a apresentação, evitar uploads grandes e tráfego simultâneo; observar logs e fazer uma chamada de aquecimento antes do horário.

## Configuração no Render

1. Conectar o repositório e selecionar a branch que contém estes arquivos.
2. Criar/sincronizar o Blueprint da raiz. Ele define apenas o serviço `biocargo-demo`, `runtime: docker`, `plan: free`, região `virginia`, contexto Docker da raiz e health check `/api/v1/health`. O deploy automático fica desligado; iniciar o deploy manualmente após revisar as variáveis.
3. Informar no painel os três valores secretos solicitados pelo Blueprint:

   | Variável | Valor |
   | --- | --- |
   | `MYSQL_PASSWORD` | Senha forte inédita para `biocargo_app`; não reutilizar a senha do MySQL local. |
   | `MYSQL_ROOT_PASSWORD` | Senha forte inédita para root MySQL; não será usada pelo backend. |
   | `SESSION_SECRET` | Segredo aleatório forte para assinar sessões. |

4. Confirmar os valores não secretos no Blueprint: `MYSQL_DATABASE=biocargo`, `MYSQL_USER=biocargo_app`, `CORS_ORIGINS=https://bio-cargo-ten.vercel.app`, `SESSION_COOKIE_SAME_SITE=none`, `SESSION_COOKIE_SECURE=true`, `UPLOADS_DIR=/tmp/biocargo-uploads`, `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME=biocargo`, `DB_USER=biocargo_app`, `DB_CONNECTION_LIMIT=5`, `NODE_OPTIONS=--max-old-space-size=128` e `NODE_ENV=production`. Render injeta `PORT`; não cadastrar uma porta fixa.
5. Fazer o deploy manual e acompanhar os logs. Falha no MySQL, no schema ou no Express encerra o container e aparece nos logs de deploy/runtime.

O serviço não declara disco e não expõe a porta 3306. Não criar serviço adicional de banco, worker ou cron.

## Configuração na Vercel

No projeto frontend já publicado, configurar `VITE_API_URL` com a URL HTTPS pública final `https://<nome-do-servico>.onrender.com` (sem `/api/v1`). A aplicação acrescenta esse prefixo. Depois, reconstruir e publicar o frontend. A URL real só existe após criar o serviço Render.

## Sessões, CORS e CSRF

O backend mantém CORS com credenciais, validação de origem, proteção CSRF e cookie HTTP-only. O Blueprint permite somente a origem Vercel acima. Produção exige cookie `Secure`; `SameSite=None` permite envio cross-site via `fetch` com credenciais.

Vercel (`vercel.app`) e Render (`onrender.com`) são sites distintos. Alguns navegadores bloqueiam cookies de terceiros mesmo com `SameSite=None; Secure`; testar login, sessão, logout e CSRF no navegador e dispositivo usados na apresentação. `SESSION_COOKIE_DOMAIN` deve ficar ausente para os domínios padrão. Um domínio próprio compartilhado poderia reduzir esse risco, mas não faz parte desta configuração de orçamento zero.

## Limitações gratuitas

- O Render suspende Web Services gratuitos após 15 minutos sem tráfego; o primeiro acesso pode levar cerca de um minuto para acordar o serviço.
- O filesystem é efêmero e pode ser apagado em suspensão, reinicialização ou novo deploy. Banco, sessões, fotos e comprovantes podem desaparecer.
- O Render pode reiniciar a instância; não há alta disponibilidade, escalabilidade horizontal, shell/SSH ou disco persistente neste plano.
- 750 horas gratuitas mensais são compartilhadas pelo workspace; tráfego de saída e minutos de build também têm limites incluídos.
- O limite de 512 MB deixa pouca margem para executar banco e API juntos. Este perfil é somente para demonstração de baixa concorrência, não para produção.

Consulte as [limitações atuais do Free](https://render.com/docs/free), a [configuração Docker](https://render.com/docs/docker), a [especificação de Blueprints](https://render.com/docs/blueprint-spec) e os [health checks](https://render.com/docs/health-checks) antes da publicação.

## Checklist da demonstração

- [ ] Branch selecionada contém o Dockerfile, entrypoint, `my.cnf`, `.dockerignore`, `render.yaml` e esta documentação.
- [ ] Três segredos foram cadastrados no painel Render; nenhum segredo consta nos arquivos.
- [ ] Serviço implantou sem erro de memória e `/api/v1/health` retorna 2xx.
- [ ] Health check confirma MySQL, schema e tabela `sessions`.
- [ ] `VITE_API_URL` aponta para a URL HTTPS real do Render e o frontend foi reconstruído.
- [ ] CORS aceita exatamente `https://bio-cargo-ten.vercel.app`.
- [ ] Login, sessão, CSRF, logout, busca e fluxos que serão apresentados foram testados no navegador-alvo.
- [ ] Serviço foi aquecido imediatamente antes da apresentação; dados importantes não dependem do banco efêmero.
