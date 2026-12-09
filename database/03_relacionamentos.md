# Relacionamentos do banco de dados — BioCargo

Este documento descreve as entidades e restrições estruturais declaradas em [`01_schema.sql`](./01_schema.sql). Cardinalidades abaixo derivam das FKs, nulabilidade e índices `UNIQUE` do schema; regras adicionais verificadas pelos handlers são separadas na seção 5. O dicionário de colunas está em [`02_dicionario_dados.md`](./02_dicionario_dados.md).

## 1. Entidades

O schema principal define oito entidades de negócio: `usuario`, `empresa`, `motorista`, `qualificacao`, `veiculo`, `demanda`, `interesse` e `comprovante_entrega`. A biblioteca de sessões do backend mantém ainda a tabela operacional `sessions`, fora do schema principal e do modelo de negócio; ela não participa do diagrama ER abaixo.

Cada tabela de negócio tem `id INT AUTO_INCREMENT PRIMARY KEY`. As FKs apontam para a PK `id` da entidade referenciada. Os nomes de constraints e campos completos constam em `01_schema.sql` e `02_dicionario_dados.md`.

## 2. Relacionamentos e cardinalidades

### `usuario` — `empresa`

- FK: `empresa.usuario_id` → `usuario.id` (`fk_empresa_usuario`).
- `empresa.usuario_id` é `NOT NULL` e `UNIQUE`.
- Cada empresa pertence a exatamente um usuário; cada usuário pode ter zero ou uma empresa.
- O SQL não exige que `usuario.tipo_usuario` seja `EMPRESA`.

### `usuario` — `motorista`

- FK: `motorista.usuario_id` → `usuario.id` (`fk_motorista_usuario`).
- `motorista.usuario_id` é `NOT NULL` e `UNIQUE`.
- Cada motorista pertence a exatamente um usuário; cada usuário pode ter zero ou um motorista.
- O SQL não exige que `usuario.tipo_usuario` seja `MOTORISTA` nem impede que o mesmo usuário tenha também um registro em `empresa`.

### `motorista` — `qualificacao`

- FK: `qualificacao.motorista_id` → `motorista.id` (`fk_qualificacao_motorista`), `NOT NULL`.
- Cada qualificação pertence a exatamente um motorista; um motorista pode ter zero ou várias qualificações.
- `qualificacao.motorista_id` não é `UNIQUE`.

### `motorista` — `veiculo`

- FK: `veiculo.motorista_id` → `motorista.id` (`fk_veiculo_motorista`), `NOT NULL`.
- Cada veículo pertence a exatamente um motorista; um motorista pode ter zero ou vários veículos.
- `veiculo.motorista_id` não é `UNIQUE`.

### `empresa` — `demanda`

- FK: `demanda.empresa_id` → `empresa.id` (`fk_demanda_empresa`), `NOT NULL`.
- Cada demanda pertence a exatamente uma empresa; uma empresa pode ter zero ou várias demandas.
- `demanda.empresa_id` não é `UNIQUE`.

### `empresa` — `interesse`

- FK: `interesse.empresa_id` → `empresa.id` (`fk_interesse_empresa`), `NOT NULL`.
- Cada interesse referencia exatamente uma empresa; uma empresa pode estar associada a zero ou vários interesses.
- Não há `UNIQUE` para a combinação empresa/motorista/demanda.

### `motorista` — `interesse`

- FK: `interesse.motorista_id` → `motorista.id` (`fk_interesse_motorista`), `NOT NULL`.
- Cada interesse referencia exatamente um motorista; um motorista pode estar associado a zero ou vários interesses.
- `interesse.motorista_id` não é `UNIQUE`.

### `veiculo` — `interesse`

- FK: `interesse.veiculo_id` → `veiculo.id` (`fk_interesse_veiculo`).
- `interesse.veiculo_id` é anulável. Cada interesse pode referenciar zero ou um veículo; um veículo pode aparecer em zero ou vários interesses.
- A FK exige a existência do veículo quando o campo é preenchido, mas não exige que o veículo pertença ao motorista do mesmo interesse.

### `demanda` — `interesse`

- FK: `interesse.demanda_id` → `demanda.id` (`fk_interesse_demanda`).
- `interesse.demanda_id` é anulável. Cada interesse pode estar associado a zero ou uma demanda; uma demanda pode estar associada a zero ou vários interesses.
- A nulabilidade permite interesses sem demanda vinculada. Não há constraint que obrigue `interesse.empresa_id` a ser a empresa proprietária da demanda referenciada.

### `demanda` — `comprovante_entrega`

- FK: `comprovante_entrega.demanda_id` → `demanda.id` (`fk_comprovante_demanda`), `NOT NULL` e `UNIQUE`.
- Cada comprovante referencia exatamente uma demanda; cada demanda pode ter zero ou um comprovante.

### `interesse` — `comprovante_entrega`

- FK: `comprovante_entrega.interesse_id` → `interesse.id` (`fk_comprovante_interesse`), `NOT NULL` e `UNIQUE`.
- Cada comprovante referencia exatamente um interesse; cada interesse pode ter zero ou um comprovante.

### `motorista` — `comprovante_entrega`

- FK: `comprovante_entrega.motorista_id` → `motorista.id` (`fk_comprovante_motorista`), `NOT NULL`.
- Cada comprovante referencia exatamente um motorista; um motorista pode estar associado a zero ou vários comprovantes.
- A FK não verifica que esse motorista seja o motorista do interesse indicado no mesmo comprovante.

## 3. Diagrama ER

O diagrama representa as FKs e as cardinalidades permitidas pelo schema. `sessions` foi omitida por ser tabela operacional do armazenamento de sessão e não ter FK declarada para as entidades de negócio.

```mermaid
erDiagram
    USUARIO {
        int id PK
        varchar email UK
        varchar senha
        enum tipo_usuario
        boolean status
        datetime data_cadastro
    }
    EMPRESA {
        int id PK
        int usuario_id FK,UK
        varchar razao_social
        varchar cnpj UK
    }
    MOTORISTA {
        int id PK
        int usuario_id FK,UK
        varchar nome
        varchar cpf UK
        varchar cnpj UK
        varchar foto_perfil_arquivo
        boolean disponivel
    }
    QUALIFICACAO {
        int id PK
        int motorista_id FK
        varchar titulo
        text descricao
    }
    VEICULO {
        int id PK
        int motorista_id FK
        varchar placa UK
        varchar renavam UK
        boolean disponivel
        boolean ativo
    }
    DEMANDA {
        int id PK
        int empresa_id FK
        date data_transporte
        enum status
    }
    INTERESSE {
        int id PK
        int empresa_id FK
        int motorista_id FK
        int veiculo_id FK "nullable"
        int demanda_id FK "nullable"
        enum status
        datetime data_limite_resposta
    }
    COMPROVANTE_ENTREGA {
        int id PK
        int demanda_id FK,UK
        int interesse_id FK,UK
        int motorista_id FK
        char nome_arquivo UK
        date data_entrega
        time horario_entrega
    }

    USUARIO ||--o| EMPRESA : "usuario_id"
    USUARIO ||--o| MOTORISTA : "usuario_id"
    MOTORISTA ||--o{ QUALIFICACAO : "motorista_id"
    MOTORISTA ||--o{ VEICULO : "motorista_id"
    EMPRESA ||--o{ DEMANDA : "empresa_id"
    EMPRESA ||--o{ INTERESSE : "empresa_id"
    MOTORISTA ||--o{ INTERESSE : "motorista_id"
    VEICULO o|--o{ INTERESSE : "veiculo_id opcional"
    DEMANDA o|--o{ INTERESSE : "demanda_id opcional"
    DEMANDA ||--o| COMPROVANTE_ENTREGA : "demanda_id unico"
    INTERESSE ||--o| COMPROVANTE_ENTREGA : "interesse_id unico"
    MOTORISTA ||--o{ COMPROVANTE_ENTREGA : "motorista_id"
```

Na notação, `||` indica exatamente um, `o|` zero ou um e `o{` zero ou muitos. Para cada relação, a FK obrigatória ou anulável está especificada no texto acima.

## 4. Garantias declaradas diretamente no MySQL

- PK `id` em cada tabela de negócio.
- FKs listadas nas relações acima, que exigem a existência do registro referenciado.
- Nulabilidade e enums definidos em cada coluna no schema.
- Unicidade de `usuario.email`; `empresa.usuario_id` e `empresa.cnpj`; `motorista.usuario_id`, `motorista.cpf` e `motorista.cnpj`; `veiculo.placa` e `veiculo.renavam`; `comprovante_entrega.demanda_id`, `interesse_id` e `nome_arquivo`.
- Defaults declarados no schema, incluindo `usuario.status = TRUE`, `motorista.disponivel = FALSE`, `veiculo.disponivel = FALSE`, `veiculo.ativo = TRUE`, `demanda.status = 'ABERTA'` e `interesse.status = 'PENDENTE'`.
- Índices não únicos para consultas de demandas, interesses e comprovantes. Eles não impõem unicidade.
- Não há cláusulas `ON DELETE` ou `ON UPDATE` declaradas para as FKs, portanto o schema não declara cascata.

## 5. Validações de backend e regras não garantidas estruturalmente

Os módulos `backend/src/routes/` aplicam regras da aplicação para complementar as FKs. Entre elas estão autorização por sessão e perfil, propriedade dos registros, estados válidos para operações, disponibilidade e associações compostas.

- Ao criar interesse no fluxo legado, o backend confere que o veículo pertence ao motorista e está ativo e disponível; no fluxo vinculado a uma demanda, confere a propriedade e que o veículo esteja ativo. A FK `veiculo_id` sozinha verifica apenas que o veículo existe.
- No fluxo de demanda, o backend deriva a empresa da demanda e associa o interesse a ela; o schema não impõe igualdade entre `interesse.empresa_id` e `demanda.empresa_id`.
- No fluxo de conclusão, o backend verifica o motorista ligado ao interesse aceito e à demanda em andamento antes de gravar o comprovante. As FKs de `comprovante_entrega` não impõem que `motorista_id` corresponda ao motorista de `interesse_id`, nem que esse interesse aponte para `demanda_id`.
- A aplicação verifica tipos de usuário e propriedade de perfis. O schema não impõe correspondência entre `usuario.tipo_usuario` e a tabela de perfil.
- A unicidade de CNPJ é por tabela: `empresa.cnpj` e `motorista.cnpj` possuem constraints `UNIQUE` separadas. Não existe unicidade global de CNPJ no schema.
- `empresa.usuario_id` e `motorista.usuario_id` são únicos separadamente. A estrutura permite que um mesmo usuário tenha um perfil em cada tabela.
- Prazo de resposta, expiração de interesse, transições de interesse/demanda, disponibilidade e acesso a arquivos são regras de aplicação, não regras relacionais garantidas pelas FKs.

Para os relacionamentos de motorista, veículo, interesse e comprovante, portanto, o modelo garante as referências individuais declaradas, mas a correspondência entre essas entidades depende também das verificações do backend.

### `usuario` — `aceite_documento` (adicionada por migration)

- FK: `aceite_documento.usuario_id` → `usuario.id` (`fk_aceite_documento_usuario`), `NOT NULL`.
- Cada registro pertence a exatamente um usuário; um usuário pode ter vários registros de documentos, inclusive versões futuras.
- A unicidade `(usuario_id, tipo_documento, versao_documento)` evita duplicidade da mesma versão por conta. O `CHECK` relaciona Termos de Uso a `ACEITE` e Política de Privacidade a `CIENCIA`.
- Triggers impedem atualização e exclusão dos registros pela aplicação.
