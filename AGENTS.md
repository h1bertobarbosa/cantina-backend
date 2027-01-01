# AGENTS.md — Diretrizes para Agentes de IA e Desenvolvedores

## 1. Visão Geral

- **Linguagem:** TypeScript 6 (target ES2023, `module: nodenext` emitindo CommonJS, `strict` desligado — ver `tsconfig.json`)
- **Runtime:** Node.js 26 no CI e em produção; mínimo 24.9 para desenvolver (o Nest 12 é só ESM, e o Jest só o carrega a partir dessa versão)
- **Framework principal:** NestJS 12 (Express 5), build via `@swc/core` (`nest-cli.json` builder: `swc`)
- **Persistência:** PostgreSQL via driver `pg` puro (**sem ORM**). Migrations com `dbmate` (`migrations/`)
- **Auth:** JWT (`@nestjs/jwt`) com guard global + decorator `@Public()`
- **Testes:** Jest (unitário, `@swc/jest`) + Jest/ts-jest (e2e)
- **Arquitetura:** Monólito modular por feature (`src/<feature>/`), inspirado em Nest's module/controller/service, com tentativas pontuais e inconsistentes de Ports & Adapters (repository interfaces) e Domain Entities ricas.

Resumo: cada feature é um `NestModule` próprio (controller + service + DTOs + entities). Regras de negócio ficam majoritariamente nos `*.service.ts` e em serviços de orquestração dedicados (`new-sale.service.ts`, `billing-ledger.service.ts`), que acessam o Postgres **diretamente via SQL** (não há uma camada de repositório consistente). Multi-tenancy é feita por `account_id` em toda tabela e reforçada em cada service.

> Este documento é o resumo operacional. Para regras detalhadas de um assunto específico (API HTTP, Postgres/SQL, testes), carregue sob demanda os arquivos listados na seção 12 — não é necessário lê-los para toda alteração.

## 2. Mapa do Repositório

| Caminho | Responsabilidade |
| --- | --- |
| `src/main.ts` | Bootstrap: IP real do cliente (`trust proxy` de um salto; revisar se outro proxy entrar na frente), CORS (`CORS_ORIGIN`), `ValidationPipe` global, `HttpExceptionFilter` global, encerramento em `SIGTERM`, Swagger em `/swagger` (desligado em produção, salvo `SWAGGER_ENABLED=true`) |
| `src/app.controller.ts` | `GET /healthcheck`, público: status e versão. A versão é a tag do deploy (`APP_VERSION`, gravada na imagem por `deploy.yml` e `Dockerfile`) ou `dev` |
| `src/app.module.ts` | Módulo raiz — registra `ConfigModule`, `PostgresModule.forRootAsync`, e todos os módulos de feature |
| `src/config/` | `env.validation.ts` (variáveis de ambiente validadas na inicialização; variável nova entra aqui e no `.env.example`) e `http.config.ts` (CORS e Swagger) |
| `src/postgres/` | `PostgresModule` (global, `forRootAsync()`) e `PostgresService`: `query<T>(sql, params)`, `withTransaction(operation)` e `getClient()` — único ponto de acesso ao Postgres |
| `src/signin/` | Login (limite por IP, por IP + e-mail e por e-mail via `@nestjs/throttler`, contado na tabela `rate_limits` para valer entre as réplicas) e sessões (`sessions.service.ts`, tabela `user_sessions`): token de acesso JWT curto (`JWT_EXPIRES_IN`, 15 min) e refresh token de 7 dias em cookie `HttpOnly`, trocado a cada `POST /auth/refresh`. `POST /auth/logout` encerra a sessão, `AuthGuard` global (`APP_GUARD`), `@Public()`, `@User()` decorator |
| `src/signup/` | Cadastro de conta+usuário, em transação e só com convite. O auditor gera os convites (`signup-invites.*`, tabela `signup_invites`): cada um libera um cadastro, vale 7 dias e só o hash do código é guardado. O e-mail é único em todo o sistema (`users_email_lower_idx`), e a violação responde 409 |
| `src/users/`, `src/clients/`, `src/products/` | CRUD por feature, SQL inline no service, DTOs de input/output |
| `src/sales/` | Registro de vendas (`new-sale.service.ts`) e leitura/listagem/remoção (`sales.service.ts`) |
| `src/billings/` | Faturas de clientes: `billings.service.ts` (leitura e exclusão) e `billing-ledger.service.ts` (débitos, créditos, vendas a receber e estornos, em transação) |
| `src/transactions/` | Entidade `Transaction` rica + `TransactionsRepository` (interface/porta) + `PgTransactionsRepository` (adapter) — módulo mais próximo de um padrão "correto" de repositório |
| `src/dashboard/` | Endpoints agregados (somas/consultas para relatórios) |
| `src/libs/` | Providers cross-cutting injetáveis por interface: `GUID_PROVIDER` (UUIDv7) e `HASHING_PROVIDER` (bcrypt) |
| `src/logger/` | `LOGGER` token → `PinoLogger` (`adapters/pino-logger.ts`, Pino; `pino-pretty` quando `NODE_ENV` não é `production`) — também é o logger do Nest via `app.useLogger` em `src/main.ts` |
| `src/logs/` | Consulta de logs de auditoria (tabela `logs`): `GET /logs` (paginado e filtrável) e `GET /logs/accounts`, com SQL inline. Acesso restrito ao papel `auditor` (`@Roles`) e **entre contas** — exceção à regra de multi-tenancy; não replicar em outros módulos. Não confundir com `src/logger/` |
| `src/filters/`, `src/exceptions/` | `HttpExceptionFilter` global e `ValidationException` (400, usada só no value object `TransactionPaymentMethod`) |
| `migrations/` | Migrations `dbmate` (SQL puro), nomeadas `<timestamp de 14 dígitos>_<descrição-kebab>.sql` com blocos `-- migrate:up`/`-- migrate:down` |
| `Dockerfile` | Imagem de produção (distroless, sem shell). O build copia só `src/` e os arquivos de configuração listados nele: arquivo novo necessário ao build precisa entrar ali |
| `test/` | E2E Jest (`test/jest-e2e.json`) — hoje só `app.e2e-spec.ts`, que verifica o `/healthcheck` |

## 3. Fluxo Arquitetural

Fluxo dominante:

```
HTTP → Controller (@Controller) → Service/Facade (SQL inline via PostgresService) → Postgres
```

Onde existe, um fluxo mais desacoplado aparece em `sales`/`transactions`/`billings`:

```
Controller → Service de orquestração (ex: NewSaleService) → *Repository (interface via DI token)
                                                            → PostgresService.query (SQL direto, ainda majoritário)
```

Regras observadas:

- **Multi-tenancy obrigatória:** toda entidade tem `account_id`. Toda query de leitura por `id` deve validar `row.account_id !== accountId` e lançar `NotFoundException` se divergir (ex.: `src/users/users.service.ts:106-115`, `src/sales/sales.service.ts:130-133`, `src/sales/new-sale.service.ts:196-205`). Nunca confie apenas no `WHERE account_id = $1` — o padrão do projeto é buscar por `id` e checar o `account_id` do resultado.
- `@User() user: UserSession` (`src/signin/decorators/user.decorator.ts`) injeta o payload do JWT (`sub`, `sid`, `accountId`, `email`, `name`) em qualquer handler; o `accountId` do usuário autenticado é sempre repassado manualmente ao DTO/service — nunca confiar em `accountId` vindo do body/query do cliente.
- Autenticação é global por padrão: `AuthGuard` é registrado como `APP_GUARD` dentro de `src/signin/signin.module.ts:24-25` (não em `app.module.ts`), então toda rota de qualquer módulo exige JWT válido a menos que marcada com `@Public()` (`src/signin/decorators/public.decorator.ts`).
- Papéis (`users.role`): `operator`, `admin` e `auditor`. Restrinja rotas com `@Roles(...)` ou `@RolesOrSelf(...)` (`src/signin/decorators/roles.decorator.ts`); o `RolesGuard` global consulta o papel no banco, então nunca autorize pelo `role` do token, que serve só para a interface. O papel `auditor` só é atribuído por SQL.
- Usuário inativo (`users.active = false`) não entra, não renova a sessão e não passa pelo `RolesGuard`. Desativar encerra as sessões dele.
- Dependências entre módulos fluem de feature → `libs`/`postgres`/`logger`/`transactions` (import explícito do módulo). `transactions` é importado por `sales` e `billings` como dependência compartilhada — não crie import reverso (`transactions` não deve depender de `sales`/`billings`).

## 4. Convenções de Código

### Nomenclatura
- Arquivos: `kebab-case.tipo.ts` (`create-user.dto.ts`, `pg-sale.repository.ts`, `billing-item-type.vo.ts`).
- Classes/Interfaces: `PascalCase`; DTOs terminam em `Dto` (`CreateUserDto`, `OutputUserDto`); Value Objects em `.vo.ts` (`TransactionPaymentMethod`, `BillingItemTypeEnum`).
- Tokens de injeção por interface: `UPPER_SNAKE_CASE` `Symbol` exportado junto da interface no mesmo arquivo (`GUID_PROVIDER`, `HASHING_PROVIDER`, `TRANSACTIONS_REPOSITORY`).
- Tabelas/colunas SQL: `snake_case` (`account_id`, `created_at`, `payed_at`). Interfaces "table shape" (o retorno cru do `pg`) são nomeadas `<Entidade>Table` (`UsersTable`, `ProductTable`, `TransactionTable`, `BillingsTable`) e mantêm os campos em `snake_case`.

### Organização de arquivos
- Cada feature em `src/<feature>/` com subpastas `dto/`, `entities/`, e opcionalmente `repository/`.
- DTOs de entrada (`create-*.dto.ts`, `update-*.dto.ts`, `query-*.dto.ts`) usam `class-validator` + `@ApiProperty()`/`@ApiPropertyOptional()`.
- DTOs de saída (`output-*.dto.ts`) são classes com construtor que mapeia `snake_case` → `camelCase` e um factory estático `static fromTable(row: XTable)` (ex.: `src/users/dto/output-user.dto.ts`, `src/billings/dto/output-billing.dto.ts`).
- Entidades de domínio "ricas" (quando existem) têm construtor **privado**, factories estáticos `getInstance()`/`fromData()`, e só expõem getters/poucos setters (`src/transactions/entities/transaction.entity.ts`, `src/products/entities/product.entity.ts`). Nunca exponha campos públicos mutáveis nessas entidades.

### Imports e dependências
- Imports internos usam alias `src/...` (`paths` no `tsconfig.json`), ex.: `import { PostgresService } from 'src/postgres/postgres.service'`. Dentro do próprio módulo, prefira relativo (`../ports/billint-table.interface`).
- Providers com múltiplas implementações são registrados por token no `@Module` (`{ provide: TOKEN, useClass: Impl }`) e injetados com `@Inject(TOKEN)` — nunca injete a classe concreta de um repositório/adapter diretamente quando um token existir.

### Validação
- Toda validação de payload HTTP é feita via `class-validator` nos DTOs de entrada + `ValidationPipe({ transform: true, whitelist: true })` global (`src/main.ts:14`). Não reimplemente validação manual de formato dentro do service.
- Filtros de ordenação (`orderBy`) usados em SQL dinâmico **devem** passar por uma whitelist (`Record<string, string>`) antes de entrar na query, nunca interpolar `orderBy` do usuário diretamente — padrão consolidado em `SALES_ORDER_BY_COLUMNS` (`src/sales/sales.service.ts:12-19`) e `USERS_ORDER_BY_COLUMNS` (`src/users/users.service.ts:31-36`).
- Paginação (`page`/`perPage`) tem defaults aplicados no construtor do Query DTO (`src/users/dto/query-user.dto.ts:24-30`), não no service.
- Todo id recebido é validado antes de chegar ao SQL: `@Param('id', ParseUUIDPipe)` na rota e `@IsUUID()` nos DTOs. Sem isso, o Postgres rejeita o valor e a API responde 500.

### Erros
- Use as exceções HTTP nativas do Nest (`NotFoundException`, `BadRequestException`, `UnauthorizedException`) lançadas diretamente no service — é o padrão dominante em todos os módulos.
- As mensagens aparecem para o usuário final: escreva em português, com acentos (ex.: `'Cliente não encontrado.'`). Isso vale também para o `message` dos validadores que o usuário pode acionar.
- Existe um `HttpExceptionFilter` global (`src/filters/http-exception.filter.ts`) que formata toda resposta de erro como `{ statusCode, timestamp, path, method, message }`. Não crie outro filtro de exceção paralelo.
- `ValidationException` (`src/exceptions/validation.exception.ts`) é usada só em `TransactionPaymentMethod`. Em código novo, prefira as exceções nativas do Nest.

### Logging
- Para código novo, prefira o logger injetado via `LOGGER` token (Pino) como em `src/sales/new-sale.service.ts` (`@Inject(LOGGER) private readonly logger: LoggerService`), não `Logger.log(...)` estático do Nest (ver seção 6).
- Importe o Pino pelo export nomeado (`import { Logger, pino } from 'pino'`). `import * as pino from 'pino'` compila com SWC, mas quebra no boot com `TypeError: _pino is not a function`.

### Persistência
- Único ponto de acesso ao banco: `PostgresService.query<T>(sql, params)` (`src/postgres/postgres.service.ts`), que injeta o `Pool` global via `PostgresModule.forRoot(pgConfig())` (registrado uma vez em `app.module.ts`).
- SQL é escrito à mão com placeholders posicionais (`$1, $2, ...`) — **sempre parametrizado**, nunca concatenação de valores de usuário na string (o único ponto de interpolação aceito é a whitelist de `orderBy`/`LIMIT`/`OFFSET`, que já são valores internos/sanitizados).
- Ao adicionar/alterar tabelas, criar migration em `migrations/` com `dbmate` seguindo o padrão `<timestamp de 14 dígitos>_<descrição-kebab>.sql` e blocos `-- migrate:up`/`-- migrate:down` (ver `migrations/20250913151726_add-table-billing-history.sql`). Use `npm run migrate new <descrição-kebab>` para gerar o arquivo com o timestamp correto.

### Assincronismo
- Operações independentes usam `Promise.all` (ex.: listagem + contagem em paralelo em `findAll` de `src/users/users.service.ts`).
- Escritas relacionadas usam transação: `PostgresService.withTransaction(async (client) => ...)`, com todas as queries no `client` recebido (ex.: `src/transactions/repository/pg-transactions.repository.ts`). Alguns services ainda fazem `getClient()` + `BEGIN`/`COMMIT` à mão; em código novo, use `withTransaction`.

## 5. Padrões que DEVEM ser seguidos

- [ ] Toda leitura por `id` deve validar `row.account_id === user.accountId` e lançar `NotFoundException` caso contrário. Referência: `src/users/users.service.ts:106-115`.
- [ ] `accountId` sempre vem de `@User() user: UserSession`, nunca do body/query do request. Referência: `src/sales/sales.controller.ts:29-37`.
- [ ] Ordenação dinâmica (`orderBy`) sempre passa por whitelist `Record<string,string>`. Referência: `src/sales/sales.service.ts:12-19`.
- [ ] DTOs de saída usam `static fromTable(row)` mapeando `snake_case` → `camelCase`. Referência: `src/users/dto/output-user.dto.ts`.
- [ ] Providers substituíveis (hashing, guid, repositórios) são injetados por `Symbol` token, nunca por classe concreta. Referência: `src/libs/libs.module.ts`.
- [ ] Toda query usa parâmetros posicionais (`$1, $2, ...`), nunca template string com valor de usuário embutido. Referência: qualquer `*.service.ts` em `src/`.
- [ ] Migrations novas seguem `dbmate` com `-- migrate:up`/`-- migrate:down` e nome `<timestamp de 14 dígitos>_<kebab>.sql`. Referência: `migrations/`.
- [ ] Controllers ficam finos: parseiam request (`@Param`, `@Query`, `@Body`, `@User`) e delegam 100% da lógica ao service/facade. Referência: `src/users/users.controller.ts`.

## 6. Anti-padrões que NÃO devem ser replicados

### Escritas relacionadas fora de transação

**Problema:** várias escritas relacionadas feitas com `query()` independentes deixam o banco inconsistente se uma falhar no meio.

**Faça em vez disso:** `PostgresService.withTransaction()`. Referência: `src/transactions/repository/pg-transactions.repository.ts`.

### Logger estático do Nest ou `console`

**Problema:** `Logger.log(...)` e `console.*` escondem a dependência e dificultam o mock em testes.

**Faça em vez disso:** injete `@Inject(LOGGER) private readonly logger: LoggerService`. Referência: `src/sales/new-sale.service.ts`.

### Parâmetro `@User() user` sem tipo

**Faça em vez disso:** sempre anotar `@User() user: UserSession` (`src/signin/decorators/user.decorator.ts`).

### Testes que só checam `toBeDefined()`

**Problema:** não cobrem nenhuma regra de negócio e dão falsa sensação de cobertura.

**Faça em vez disso:** cubra o caminho feliz, os erros (`NotFoundException` por `account_id` divergente) e os cálculos, mockando `PostgresService`. Referência: `src/clients/clients.service.spec.ts`.

## 7. Como Implementar uma Nova Funcionalidade

Fluxo típico (HTTP CRUD por feature), seguindo o padrão dominante (ex.: `users`, `products`, `clients`):

1. **Migration:** criar `migrations/<timestamp>_create-<tabela>-table.sql` com `dbmate` (`CREATE TABLE` em SQL puro), incluindo `id uuid` PK, `account_id uuid` FK para `accounts` (`ON DELETE RESTRICT`), `created_at`/`updated_at`.
2. **Módulo:** criar `src/<feature>/<feature>.module.ts` registrando `<Feature>Controller` e `<Feature>Service`; importar `LibsModule` se precisar de `GUID_PROVIDER`/`HASHING_PROVIDER`, e `LoggerModule` se for logar. Registrar o módulo em `src/app.module.ts`.
3. **Entities/DTOs:**
   - `src/<feature>/entities/<feature>.entity.ts` só se a lógica de negócio justificar um objeto rico (senão, um `interface <Feature>Table` no próprio service, como em `products.service.ts`/`clients.service.ts`, é aceitável — é o padrão majoritário).
   - `src/<feature>/dto/create-<feature>.dto.ts`, `update-<feature>.dto.ts`, `query-<feature>.dto.ts` com `class-validator` + `@ApiProperty`.
   - `src/<feature>/dto/output-<feature>.dto.ts` com `static fromTable(row)`.
4. **Service:** `src/<feature>/<feature>.service.ts` injeta `PostgresService` (+ `GUID_PROVIDER`/`HASHING_PROVIDER` se precisar); implementa `create/findAll/findOne/update/remove` seguindo `users.service.ts` como referência — sempre filtrando/validando por `accountId`, sempre com whitelist de `orderBy` se houver ordenação dinâmica.
5. **Controller:** `src/<feature>/<feature>.controller.ts` com `@ApiTags`, `@ApiBearerAuth`, injeta `@User() user: UserSession`, repassa `accountId` ao DTO/service; sem lógica de negócio no handler.
6. **Erros:** lançar `NotFoundException`/`BadRequestException` nativos do Nest no service; não criar filtro de exceção próprio.
7. **Testes:** criar/expandir `<feature>.service.spec.ts` mockando `PostgresService` (não usar banco real) e cobrindo: caminho feliz, `NotFoundException` por `id` inexistente/`account_id` divergente, e regra de negócio específica (cálculo, validação condicional).
8. **Validar antes de concluir:** rodar `npm run lint`, `npm run test`, `npm run build` (ver seção 9).

### Se a operação envolver múltiplas tabelas (ex.: venda gerando fatura)

Siga `src/billings/billing-ledger.service.ts`: uma única transação para todas as escritas, incluindo o log de auditoria (`PostgresService.withTransaction()` em código novo).

## 8. Estratégia de Testes

- **Unitário:** Jest + `@swc/jest`, arquivos `*.spec.ts` colocados ao lado do código-fonte em `src/`. `rootDir: src`, `testRegex: .*\.spec\.ts$` (config em `package.json`). Rodar com `npm run test`, não com `npx jest`: o script passa `--experimental-vm-modules`, exigido pelo Nest 12.
- **E2E:** Jest + `ts-jest`, config em `test/jest-e2e.json`, arquivos `*.e2e-spec.ts` em `test/`. Hoje só há a verificação do `/healthcheck`. Rodar com `npm run test:e2e` (exige as variáveis de ambiente do `.env.example`).
- **Cobertura:** `npm run test:cov` gera relatório em `coverage/`.
- Não há banco de testes dedicado nem fixtures: os specs mockam `PostgresService` com um objeto simples, como `{ query: jest.fn() }`.

## 9. Comandos Úteis

```bash
# instalar dependências
npm install

# desenvolvimento (watch mode)
npm run start:dev

# build
npm run build

# produção (após build)
npm run start:prod

# lint (com --fix)
npm run lint

# formatação
npm run format

# pre-commit (Husky + lint-staged): roda sozinho no git commit, nos *.ts em stage
# corrige o que for possível e bloqueia o commit se sobrar erro; para testar à mão:
npx lint-staged

# testes unitários
npm run test
npm run test:watch
npm run test:cov

# testes e2e
npm run test:e2e

# migrations (dbmate)
npm run migrate up
npm run migrate down
npm run migrate new <descrição-kebab>
npm run migrate status
```

Banco local via Docker: `docker compose up -d db` (ver `README.md` e `docker-compose.yml`).

## 10. Checklist antes de concluir uma alteração

- [ ] A implementação respeita as fronteiras arquiteturais existentes (controller fino, lógica no service/facade, acesso a dados via `PostgresService` ou repositório do módulo).
- [ ] Toda leitura/escrita por `id` valida `account_id` do usuário autenticado.
- [ ] Não foi replicado nenhum anti-padrão legado da seção 6 (SQL sem transação em escrita multi-tabela, `Logger.log` estático em vez do `LOGGER` injetado, `@User() user` sem tipo `UserSession`).
- [ ] Validações de entrada estão no DTO (`class-validator`), não reimplementadas no service.
- [ ] Ordenação/filtros dinâmicos passam por whitelist antes de entrar em SQL.
- [ ] Erros usam exceções nativas do Nest (`NotFoundException`, `BadRequestException`, etc.).
- [ ] Testes relevantes foram adicionados/atualizados (idealmente com mocks reais, não apenas `toBeDefined()`).
- [ ] `npm run lint`, `npm run test` e `npm run build` passam.
- [ ] Migration criada/atualizada em `migrations/` se houve mudança de schema.
- [ ] Nenhuma mudança não relacionada foi introduzida.

## 11. Áreas de Atenção

- **Transações escritas à mão:** `clients`, `billings` e `billing-ledger` repetem `BEGIN`/`COMMIT`/`ROLLBACK`; migrar para `withTransaction` ao tocar neles.
- **Camada de repositório parcial:** só `transactions` tem repositório; os demais módulos acessam o Postgres direto do service. É o padrão dominante — alinhar com o time antes de introduzir repositório em outro módulo.
- **Cobertura e2e mínima:** `test/app.e2e-spec.ts` só verifica o `/healthcheck` e não roda no CI.
- **`signin.service.ts` define sua própria `interface UserTable` local** (diferente de `UsersTable` em `src/users/ports/users-table.interface.ts`) com tipos que não batem com o schema real (`id: number`/`account_id: number`, enquanto a migration `migrations/20240810225346_create-users-table.sql` define `id`/`account_id` como `uuid`) — tratar como anotação de tipo imprecisa (herdada, sem efeito em runtime), não copiar esse formato para novos arquivos.

## 12. Regras Detalhadas (carregar sob demanda)

Este `AGENTS.md` cobre o essencial para qualquer alteração. Para os assuntos abaixo, existem guias mais profundos em `rules/` — **carregue apenas o arquivo relevante para a tarefa em mãos**, não todos de uma vez. Todos já foram revisados e corrigidos para refletir o stack real deste repositório (`pg` puro, `dbmate`, `account_id`, sem Clean Architecture) — cada um tem uma nota "Nota de aderência ao repositório" no topo apontando o que é real vs. aspiracional.

| Quando carregar | Arquivo | Cobre |
| --- | --- | --- |
| Criando/alterando endpoints HTTP, DTOs de request/response, paginação, códigos de status, ou revisando um contrato de API | `rules/api-style-guide.md` | Modelagem de recursos REST, `PATCH` vs `PUT` vs endpoints de comando, `404` para recurso fora do tenant, contrato de paginação (`{data, meta}`), checklist de revisão de API |
| Criando/alterando migration, tabela, índice, ou qualquer service/facade que escreve SQL | `rules/postgres-guideline.md` | Convenções de schema (tipos de coluna, PK/FK, `account_id`), quando usar transação real, quando (não) usar soft delete, exemplo de query via `PostgresService` |
| Escrevendo ou revisando uma query específica (performance, sargability, `ORDER BY`, busca `ILIKE`, paginação, índices) | `rules/postgres-queries.md` | Regras de sargability, prefixo vs. contains search, `EXISTS`/`JOIN`, whitelist de `orderBy`, índices por padrão de query |
| Criando ou revisando testes (`*.spec.ts`, e2e) | `rules/testing-standards.md` | Estrutura AAA, isolamento/determinismo, mocks com Jest, convenção de localização de testes, o que testar em unit vs. e2e |
| Desenhando/revisando uma classe, service ou interface e avaliando responsabilidade, acoplamento ou se vale a pena introduzir uma abstração (repositório, strategy, etc.) | `rules/solid-principles.md` | Aplicação pragmática de SRP/OCP/LSP/ISP/DIP com exemplos do repo, e quando **não** vale a pena abstrair |

Não é necessário carregar esses arquivos para alterações triviais (ex.: corrigir um typo, ajustar uma mensagem de erro) — use-os quando a tarefa envolver decisões de design em uma dessas áreas.
