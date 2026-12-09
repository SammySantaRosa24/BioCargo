# Dicionário de dados — BioCargo

## 1. Escopo e fonte

Este dicionário descreve as oito tabelas de negócio definidas em [`01_schema.sql`](./01_schema.sql). Os tipos, nulabilidade, valores padrão, chaves e índices apresentados abaixo refletem esse script. Regras aplicadas no backend são identificadas separadamente e não são tratadas como restrições do MySQL.

O mecanismo `express-mysql-session` utiliza uma tabela operacional chamada `sessions`, descrita em seção própria. Ela não é uma das oito tabelas de negócio nem está declarada no schema principal.

## 2. Visão geral das tabelas de negócio

| Tabela | Finalidade |
|---|---|
| `usuario` | Credenciais, tipo de conta, status e data de cadastro. |
| `empresa` | Dados do perfil empresarial associado a um usuário. |
| `motorista` | Dados do motorista PJ, disponibilidade e referência opcional à foto. |
| `qualificacao` | Qualificações pertencentes a motoristas. |
| `veiculo` | Veículos pertencentes a motoristas, com disponibilidade e estado ativo. |
| `demanda` | Necessidade de transporte publicada por uma empresa. |
| `interesse` | Manifestação de motorista relacionada a empresa e, opcionalmente, veículo e demanda. |
| `comprovante_entrega` | Metadados da conclusão de uma demanda e referência ao arquivo privado. |

## 3. Dicionário de colunas

Em todas as tabelas, `NOT NULL` é indicado como obrigatório e `NULL` como opcional. `AUTO_INCREMENT` indica geração automática do identificador. Os tipos são registrados conforme aparecem no SQL; comprimentos e precisão fazem parte do tipo.

### `usuario`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador da conta. |
| `email` | `VARCHAR(255)` | `NOT NULL` | `UNIQUE` | — | E-mail associado à conta. |
| `senha` | `VARCHAR(255)` | `NOT NULL` | — | — | Valor de senha armazenado pela aplicação. O SQL não define algoritmo ou formato do hash. |
| `tipo_usuario` | `ENUM('EMPRESA','MOTORISTA','ADMIN')` | `NOT NULL` | — | — | Tipo de conta permitido pelo schema. |
| `status` | `BOOLEAN` | `NOT NULL` | — | `TRUE` | Estado ativo/inativo da conta. |
| `data_cadastro` | `DATETIME` | `NOT NULL` | — | `CURRENT_TIMESTAMP` | Data e hora de criação da conta. |

### `empresa`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do perfil empresarial. |
| `usuario_id` | `INT` | `NOT NULL` | FK `fk_empresa_usuario` → `usuario(id)`; `UNIQUE` | — | Conta associada à empresa; cada valor pode aparecer no máximo uma vez nesta tabela. |
| `razao_social` | `VARCHAR(255)` | `NOT NULL` | — | — | Razão social. |
| `nome_fantasia` | `VARCHAR(255)` | `NULL` | — | `NULL` | Nome fantasia, quando informado. |
| `cnpj` | `VARCHAR(18)` | `NOT NULL` | `UNIQUE` | — | CNPJ da empresa; unicidade limitada a esta tabela. |
| `telefone` | `VARCHAR(20)` | `NULL` | — | `NULL` | Telefone de contato, quando informado. |

### `motorista`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do perfil de motorista. |
| `usuario_id` | `INT` | `NOT NULL` | FK `fk_motorista_usuario` → `usuario(id)`; `UNIQUE` | — | Conta associada ao motorista; cada valor pode aparecer no máximo uma vez nesta tabela. |
| `nome` | `VARCHAR(255)` | `NOT NULL` | — | — | Nome do motorista. |
| `cpf` | `VARCHAR(14)` | `NOT NULL` | `UNIQUE` | — | CPF do motorista; unicidade nesta coluna. |
| `cnpj` | `VARCHAR(18)` | `NOT NULL` | `UNIQUE` | — | CNPJ do motorista PJ; unicidade nesta coluna. |
| `telefone` | `VARCHAR(20)` | `NULL` | — | `NULL` | Telefone de contato, quando informado. |
| `foto_perfil_arquivo` | `VARCHAR(100)` | `NULL` | — | `NULL` | Identificador do arquivo privado da foto, quando cadastrada. O arquivo não é armazenado nesta coluna. |
| `disponivel` | `BOOLEAN` | `NOT NULL` | — | `FALSE` | Indicador de disponibilidade do motorista. |

### `qualificacao`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador da qualificação. |
| `motorista_id` | `INT` | `NOT NULL` | FK `fk_qualificacao_motorista` → `motorista(id)` | — | Motorista proprietário da qualificação. |
| `titulo` | `VARCHAR(255)` | `NOT NULL` | — | — | Título da qualificação. |
| `descricao` | `TEXT` | `NULL` | — | `NULL` | Descrição complementar, quando informada. |

### `veiculo`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do veículo. |
| `motorista_id` | `INT` | `NOT NULL` | FK `fk_veiculo_motorista` → `motorista(id)` | — | Motorista proprietário do veículo. |
| `placa` | `VARCHAR(8)` | `NOT NULL` | `UNIQUE` | — | Placa do veículo. |
| `renavam` | `VARCHAR(11)` | `NOT NULL` | `UNIQUE` | — | RENAVAM do veículo. |
| `marca` | `VARCHAR(100)` | `NOT NULL` | — | — | Marca do veículo. |
| `modelo` | `VARCHAR(100)` | `NOT NULL` | — | — | Modelo do veículo. |
| `descricao` | `TEXT` | `NULL` | — | `NULL` | Características complementares do veículo. |
| `ano` | `INT` | `NOT NULL` | — | — | Ano informado para o veículo. O SQL não limita a faixa de valores. |
| `disponivel` | `BOOLEAN` | `NOT NULL` | — | `FALSE` | Indicador de disponibilidade operacional. |
| `ativo` | `BOOLEAN` | `NOT NULL` | — | `TRUE` | Indicador de ativo/inativo do registro do veículo. |

### `demanda`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador da demanda. |
| `empresa_id` | `INT` | `NOT NULL` | FK `fk_demanda_empresa` → `empresa(id)` | — | Empresa que publicou a demanda. |
| `titulo` | `VARCHAR(180)` | `NOT NULL` | — | — | Título resumido da necessidade de transporte. |
| `descricao` | `TEXT` | `NOT NULL` | — | — | Descrição do transporte solicitado. |
| `porte` | `ENUM('PEQUENO','MEDIO','GRANDE')` | `NOT NULL` | — | — | Porte informado para o transporte. |
| `tipo_transporte` | `VARCHAR(100)` | `NOT NULL` | — | — | Tipo de transporte solicitado. |
| `origem_cidade` | `VARCHAR(120)` | `NOT NULL` | — | — | Cidade de origem. |
| `origem_endereco` | `VARCHAR(255)` | `NOT NULL` | — | — | Endereço de origem. |
| `origem_complemento` | `VARCHAR(500)` | `NULL` | — | `NULL` | Complemento do endereço de origem. |
| `destino_cidade` | `VARCHAR(120)` | `NOT NULL` | — | — | Cidade de destino. |
| `destino_endereco` | `VARCHAR(255)` | `NOT NULL` | — | — | Endereço de destino. |
| `destino_complemento` | `VARCHAR(500)` | `NULL` | — | `NULL` | Complemento do endereço de destino. |
| `data_transporte` | `DATE` | `NOT NULL` | — | — | Data prevista do transporte. |
| `periodo_retirada` | `VARCHAR(100)` | `NULL` | — | `NULL` | Período ou horário previsto para retirada. |
| `valor_oferecido` | `DECIMAL(10,2)` | `NOT NULL` | — | — | Valor oferecido pelo serviço. |
| `requisitos` | `TEXT` | `NULL` | — | `NULL` | Requisitos complementares do transporte. |
| `status` | `ENUM('ABERTA','EM_NEGOCIACAO','EM_ANDAMENTO','FINALIZADA','CANCELADA','EXPIRADA')` | `NOT NULL` | — | `'ABERTA'` | Estado da demanda, limitado aos valores do enum. |
| `data_criacao` | `DATETIME` | `NOT NULL` | — | `CURRENT_TIMESTAMP` | Data e hora de criação da demanda. |
| `atualizado_em` | `DATETIME` | `NOT NULL` | — | `CURRENT_TIMESTAMP`; atualizado em cada alteração da linha (`ON UPDATE CURRENT_TIMESTAMP`) | Data e hora da última atualização. |

Índice não único: `idx_demanda_empresa_status_data` em `(empresa_id, status, data_transporte)`.

### `interesse`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do interesse. |
| `empresa_id` | `INT` | `NOT NULL` | FK `fk_interesse_empresa` → `empresa(id)` | — | Empresa associada à manifestação. |
| `motorista_id` | `INT` | `NOT NULL` | FK `fk_interesse_motorista` → `motorista(id)` | — | Motorista que manifestou interesse. |
| `veiculo_id` | `INT` | `NULL` | FK `fk_interesse_veiculo` → `veiculo(id)` | `NULL` | Veículo associado opcionalmente. Quando preenchido, a FK exige um veículo existente. |
| `demanda_id` | `INT` | `NULL` | FK `fk_interesse_demanda` → `demanda(id)` | `NULL` | Demanda relacionada opcionalmente. |
| `status` | `ENUM('PENDENTE','ACEITO','RECUSADO','EXPIRADO','CANCELADO')` | `NOT NULL` | — | `'PENDENTE'` | Estado da manifestação, limitado aos valores do enum. |
| `data_criacao` | `DATETIME` | `NOT NULL` | — | `CURRENT_TIMESTAMP` | Data e hora de criação. |
| `data_limite_resposta` | `DATETIME` | `NOT NULL` | — | — | Prazo para resposta; o SQL não calcula o prazo. |
| `cancelado_por` | `ENUM('EMPRESA','MOTORISTA')` | `NULL` | — | `NULL` | Tipo de participante que cancelou, quando aplicável. |
| `observacao_cancelamento` | `TEXT` | `NULL` | — | `NULL` | Justificativa de cancelamento, quando aplicável. |
| `data_cancelamento` | `DATETIME` | `NULL` | — | `NULL` | Data e hora do cancelamento, quando aplicável. |

Índices não únicos: `idx_interesse_demanda_data` em `(demanda_id, data_criacao)` e `idx_interesse_demanda_motorista_status` em `(demanda_id, motorista_id, status)`.

### `comprovante_entrega`

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `INT AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do comprovante. |
| `demanda_id` | `INT` | `NOT NULL` | FK `fk_comprovante_demanda` → `demanda(id)`; `UNIQUE` | — | Demanda concluída; cada demanda pode aparecer no máximo uma vez nesta tabela. |
| `interesse_id` | `INT` | `NOT NULL` | FK `fk_comprovante_interesse` → `interesse(id)`; `UNIQUE` | — | Interesse relacionado; cada interesse pode aparecer no máximo uma vez nesta tabela. |
| `motorista_id` | `INT` | `NOT NULL` | FK `fk_comprovante_motorista` → `motorista(id)` | — | Motorista registrado como responsável pelo comprovante. |
| `nome_arquivo` | `CHAR(40)` | `NOT NULL` | `UNIQUE` | — | Identificador do arquivo privado armazenado fora da tabela. |
| `mime_type` | `ENUM('image/jpeg','image/png')` | `NOT NULL` | — | — | Tipo MIME permitido para a imagem. |
| `tamanho_bytes` | `INT UNSIGNED` | `NOT NULL` | — | — | Tamanho do arquivo em bytes. |
| `data_entrega` | `DATE` | `NOT NULL` | — | — | Data efetiva da entrega informada. |
| `horario_entrega` | `TIME` | `NOT NULL` | — | — | Horário efetivo da entrega informado. |
| `nome_recebedor` | `VARCHAR(255)` | `NOT NULL` | — | — | Nome de quem recebeu a entrega. |
| `observacoes` | `VARCHAR(2000)` | `NOT NULL` | — | — | Observações da conclusão. |
| `enviado_em` | `DATETIME` | `NOT NULL` | — | `CURRENT_TIMESTAMP` | Data e hora do registro do comprovante. |

Índice não único: `idx_comprovante_motorista_enviado` em `(motorista_id, enviado_em)`.

## 4. Tabela operacional de sessões

`express-mysql-session`, usado com `express-session` pelo backend, utiliza `sessions` para persistir sessões. A definição abaixo vem do schema da biblioteca instalada e não de `database/01_schema.sql`; portanto, não compõe as oito tabelas de negócio.

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `session_id` | `VARCHAR(128)` | `NOT NULL` | PK | — | Identificador da sessão. |
| `expires` | `INT(11) UNSIGNED` | `NOT NULL` | — | — | Instante de expiração armazenado como valor inteiro pela biblioteca. |
| `data` | `MEDIUMTEXT` | `NULL` | — | `NULL` | Conteúdo serializado da sessão. |

A tabela operacional não declara chave estrangeira para `usuario`; a relação entre a sessão e a conta está no conteúdo da sessão gerenciado pela aplicação.

## Registro de aceites legais (migration)

A migration `migrations/20261208_001_create_legal_acceptance.sql` adiciona `aceite_documento` sem alterar nem preencher dados das tabelas existentes. Cada cadastro grava duas linhas associadas ao novo `usuario.id`: `TERMOS_DE_USO` com natureza `ACEITE` e `POLITICA_DE_PRIVACIDADE` com natureza `CIENCIA`. `tipo_perfil` registra o perfil definido pela rota; `versao_documento` vem da configuração do servidor; `aceito_em` recebe `CURRENT_TIMESTAMP(6)` do MySQL.

| Coluna | Tipo | Nulabilidade | Chave/restrição | Padrão | Finalidade |
|---|---|---|---|---|---|
| `id` | `BIGINT UNSIGNED AUTO_INCREMENT` | `NOT NULL` | PK | — | Identificador do registro. |
| `usuario_id` | `INT` | `NOT NULL` | FK `fk_aceite_documento_usuario` → `usuario(id)` | — | Conta a que o registro pertence. |
| `tipo_perfil` | `ENUM('EMPRESA','MOTORISTA')` | `NOT NULL` | — | — | Perfil definido pelo endpoint de cadastro. |
| `tipo_documento` | `ENUM('TERMOS_DE_USO','POLITICA_DE_PRIVACIDADE')` | `NOT NULL` | — | — | Documento individual relacionado ao registro. |
| `natureza_registro` | `ENUM('ACEITE','CIENCIA')` | `NOT NULL` | `CHECK chk_aceite_documento_natureza` | — | Distingue o aceite dos termos da ciência da política. |
| `versao_documento` | `VARCHAR(30)` | `NOT NULL` | Parte de `uq_aceite_documento_usuario_versao` | — | Versão definida pelo backend. |
| `aceito_em` | `DATETIME(6)` | `NOT NULL` | — | `CURRENT_TIMESTAMP(6)` | Horário de inserção gerado pelo MySQL. |

O índice único impede duplicar a mesma versão de documento por usuário. Triggers da migration rejeitam `UPDATE` e `DELETE` sobre registros de aceite.

## 5. Índices e restrições no schema principal

- Todas as oito tabelas possuem `id INT AUTO_INCREMENT PRIMARY KEY`.
- `UNIQUE` está definido em `usuario.email`; `empresa.usuario_id` e `empresa.cnpj`; `motorista.usuario_id`, `motorista.cpf` e `motorista.cnpj`; `veiculo.placa` e `veiculo.renavam`; `comprovante_entrega.demanda_id`, `interesse_id` e `nome_arquivo`.
- As FKs estão documentadas junto às colunas e nos relacionamentos em [`03_relacionamentos.md`](./03_relacionamentos.md).
- Índices secundários nomeados: `idx_demanda_empresa_status_data`, `idx_interesse_demanda_data`, `idx_interesse_demanda_motorista_status` e `idx_comprovante_motorista_enviado`.
- As FKs não especificam `ON DELETE` nem `ON UPDATE`; o schema não declara ações de cascata.

## 6. Garantias do banco, validações da aplicação e regras de negócio

### Garantido estruturalmente pelo MySQL

O MySQL aplica tipos, `NOT NULL`, enums, defaults, chaves primárias e estrangeiras, índices e unicidades descritos acima. As unicidades de `empresa.cnpj` e `motorista.cnpj` são independentes: não há unicidade global entre as duas tabelas. Do mesmo modo, a unicidade de `usuario_id` em cada tabela de perfil não impede o mesmo usuário de possuir uma linha em `empresa` e outra em `motorista`.

### Validado pelo backend

O backend valida formato e normalização de documentos, correspondência entre perfil e tipo de usuário nos fluxos de cadastro, acesso por sessão/perfil, propriedade de registros, disponibilidade de motorista/veículo e estados permitidos. Ao incluir veículo num interesse, a aplicação confere que ele pertence ao motorista e está ativo/disponível. Na conclusão, a rota confere que o motorista corresponde ao interesse aceito da demanda, registra o comprovante e altera o estado da demanda dentro da operação transacional.

### Regras sem garantia estrutural no schema

- CNPJ globalmente único entre `empresa` e `motorista` e exclusividade entre esses dois tipos de perfil por usuário.
- Correspondência entre `usuario.tipo_usuario` e o registro de perfil em `empresa` ou `motorista`.
- Que `interesse.empresa_id` corresponda à empresa dona da `interesse.demanda_id`.
- Que `interesse.veiculo_id` pertença ao `interesse.motorista_id`.
- Que `comprovante_entrega.motorista_id` seja o motorista indicado pelo `comprovante_entrega.interesse_id`, ou que o interesse pertença à demanda indicada pelo comprovante.
- Transições de status, prazo de resposta de 24 horas, disponibilidade e autorização de leitura/escrita.

Essas regras são verificadas pelos handlers do backend nos fluxos implementados. As FKs isoladas apenas exigem que cada valor referenciado exista; não impõem as correspondências compostas listadas acima. A existência das regras no backend não as transforma em restrições garantidas pelo banco.
