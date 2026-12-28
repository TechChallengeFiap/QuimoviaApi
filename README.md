<p align="center">
  <img src="./QuimoviaLogo.jfif" alt="Quimovia Logo" width="260" style="border-radius: 16px;" />
</p>

<h1 align="center">Quimovia API</h1>

<p align="center">
  <strong>Sistema de Gestão, Conformidade e Rastreabilidade de Cargas Químicas Portuárias</strong><br />
  <em>Pós-Graduação em Full Stack Development — FIAP (Tech Challenge - Fases 2 e 3)</em>
</p>

<p align="center">
  <a href="https://github.com/TechChallengeFiap/QuimoviaApi/actions/workflows/ci.yml">
    <img src="https://github.com/TechChallengeFiap/QuimoviaApi/actions/workflows/ci.yml/badge.svg" alt="CI - Integração Contínua" />
  </a>
  <img src="https://img.shields.io/badge/version-0.0.1-blue.svg" alt="Versão do Projeto" />
  <img src="https://img.shields.io/badge/Node.js-v24-339933?logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/NestJS-v12-E0234E?logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/TypeScript-v6-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Prisma-v7-2D3748?logo=prisma&logoColor=white" alt="Prisma ORM" />
  <img src="https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white" alt="MySQL" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/OpenAPI-Swagger-85EA2D?logo=swagger&logoColor=black" alt="Swagger" />
  <img src="https://img.shields.io/badge/Testes-Jest-C21325?logo=jest&logoColor=white" alt="Jest" />
  <img src="https://img.shields.io/badge/Linter-Oxlint-cyan" alt="Oxlint" />
  <img src="https://img.shields.io/badge/license-UNLICENSED-lightgrey.svg" alt="Licença" />
</p>

---

## Sumário

- [1. Sobre o projeto](#1-sobre-o-projeto)
- [2. Fluxo principal](#2-fluxo-principal)
- [3. Objetivos](#3-objetivos)
- [4. Escopo das Fases 2 e 3](#4-escopo-das-fases-2-e-3)
- [5. Arquitetura e organização](#5-arquitetura-e-organização)
- [6. Tecnologias utilizadas](#6-tecnologias-utilizadas)
- [7. Modelagem e persistência de dados](#7-modelagem-e-persistência-de-dados)
- [8. Configuração e execução](#8-configuração-e-execução)
- [9. Documentação da API e endpoints](#9-documentação-da-api-e-endpoints)
- [10. Qualidade de software e testes](#10-qualidade-de-software-e-testes)
- [11. Integração contínua](#11-integração-contínua)
- [12. Equipe](#12-equipe)

---

## 1. Sobre o projeto

O **Quimovia** é um sistema de gestão de cargas químicas em um contexto portuário inspirado nas operações do Porto de Santos.

O controle manual dessas informações dificulta a identificação de pendências, a atribuição de responsabilidades e a consulta ao histórico das cargas. A API organiza esses registros e aplica regras para controlar a liberação, o bloqueio e a movimentação.

O projeto é desenvolvido para o Tech Challenge da pós-graduação em Full Stack Development da FIAP. O backend nasceu na Fase 2, a partir da [modelagem e da arquitetura definidas na Fase 1](https://github.com/TechChallengeFiap/Quimovia). Na Fase 3, recebeu as rotas de administradores, operadores e despachantes e passou a exigir autenticação. A interface web está no repositório [QuimoviaFront](https://github.com/TechChallengeFiap/QuimoviaFront).

## 2. Fluxo principal

O processo começa no cadastro dos produtos e acompanha a carga até sua movimentação e finalização:

1. Autenticar-se com um perfil que permita a operação.
2. Cadastrar os produtos químicos e seus documentos.
3. Registrar uma carga vinculada a um produto químico, informando a quantidade e o responsável técnico.
4. Cadastrar a documentação da carga.
5. Registrar as inspeções e seus resultados.
6. Atualizar o status da carga para liberação, bloqueio ou cancelamento, conforme as regras de negócio.
7. Registrar a movimentação e a finalização das cargas liberadas.

## 3. Objetivos

O projeto tem como objetivo centralizar as informações de produtos e cargas químicas, organizar a documentação e as inspeções e identificar os responsáveis pelas operações. O histórico de ações e alterações mantém a rastreabilidade das operações.

A API deve oferecer documentação clara e uma estrutura que facilite testes, manutenção e evolução.

## 4. Escopo das Fases 2 e 3

### 4.1. Fase 2

A Fase 2 entregou a primeira API REST do projeto, com persistência de dados, regras de negócio e gerenciamento de usuários, perfis e sessões. A aplicação inclui registros de auditoria para acompanhar as ações realizadas.

A entrega reúne:

- documentação dos endpoints e exemplos de uso;
- testes automatizados dos principais fluxos;
- ambiente de execução com API e banco em containers;
- automação da validação, compilação e execução dos testes.

### 4.2. O que já existia e o que foi feito na Fase 3

| Área              | Já existia (Fase 2)                                          | Desenvolvido na Fase 3                                                                                      |
| ----------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Autenticação      | `POST /auth/login` por e-mail, `POST /auth/logout` e sessões | Campo `login`, `POST /operadores/autenticacao` e `POST /despachantes/autenticacao`                          |
| Autorização       | Perfis de usuário, exigidos apenas em parte das rotas        | Todas as rotas protegidas, exceto as três de autenticação; alterações restritas a operador e administrador  |
| Usuários          | CRUD em `/users`                                             | Rotas `/administradores`, `/operadores` e `/despachantes`, com paginação; filtro por login nas duas últimas |
| Administrador     | Criação por seed                                             | Seed documentado, com a senha obrigatória no `.env` e sem credencial fixa no Compose                        |
| Produtos químicos | Cadastro, edição, status e documentos                        | Sem mudança de regra; rotas protegidas                                                                      |
| Lotes             | Cadastro e transições de status                              | Unidade, saldo, reserva pela carga e histórico de movimentações                                             |
| Cargas químicas   | Registro, regras de liberação e transições de status         | Vínculo com o lote e `GET /chemical-shipment/:id/status-history`                                            |
| Integração        | Docker com API e banco                                       | CORS configurável e execução integrada com o front                                                          |
| Testes            | Unitários e E2E                                              | Autorização em todas as rotas, sessão vencida e senha fora das respostas                                    |

As regras de negócio e as transições de status da Fase 2 continuam valendo.

### 4.3. Perfis de acesso

| Perfil            | O que pode fazer                                                                |
| ----------------- | ------------------------------------------------------------------------------- |
| **Administrador** | Acessa todas as operações e é o único que gerencia administradores e operadores |
| **Operador**      | Mantém produtos e lotes, registra cargas, altera status e gerencia despachantes |
| **Despachante**   | Consulta produtos, cargas e status, sem alterar dados da operação               |

Sem um token válido, a API responde `401`. Com um perfil sem permissão, responde `403`. A matriz completa está em [Perfis e permissões](./docs/arquitetura/03-perfis-e-permissoes.md).

## 5. Arquitetura e organização

O backend é um **monólito modular**, orientado por **Domain-Driven Design (DDD)** e **Clean Architecture**. Os módulos em `src/modules/` organizam produtos, cargas, documentação, inspeções, usuários e auditoria. Cada contexto separa domínio, casos de uso, persistência e apresentação HTTP.

O NestJS foi escolhido por oferecer módulos e injeção de dependências, além de integração com validação, Swagger e testes. As decisões e a estrutura de pastas estão documentadas em [Fundamentos e decisões](./docs/arquitetura/01-fundamentos-e-decisoes.md) e [Organização e aplicação](./docs/arquitetura/02-organizacao-e-aplicacao.md). O mapeamento dos perfis do edital para os perfis da API está em [Perfis e permissões](./docs/arquitetura/03-perfis-e-permissoes.md).

## 6. Tecnologias utilizadas

| Área                 | Tecnologias adotadas no repositório                      |
| -------------------- | -------------------------------------------------------- |
| Execução             | Node.js 24, utilizado no Dockerfile e no CI.             |
| Backend              | NestJS 12 e TypeScript 6.                                |
| Persistência         | MySQL 8.4 e Prisma ORM 7, com `@prisma/adapter-mariadb`. |
| Validação            | `class-validator` e `class-transformer`.                 |
| Documentação da API  | Swagger/OpenAPI com `@nestjs/swagger`.                   |
| Testes               | Jest e Supertest.                                        |
| Análise e formatação | Oxlint e Prettier.                                       |
| Containers           | Docker e Docker Compose.                                 |
| Integração contínua  | GitHub Actions.                                          |

As versões e dependências estão declaradas no [`package.json`](./package.json) e no lockfile.

## 7. Modelagem e persistência de dados

O projeto utiliza **MySQL** porque seus dados são estruturados e possuem relacionamentos entre produtos, cargas, usuários e inspeções. O modelo relacional permite consultas com índices e integridade referencial; o Prisma realiza o mapeamento e mantém as migrações versionadas.

O produto químico reúne os dados de identificação e risco. A carga registra a operação vinculada a esse produto por `productId`, com quantidade e responsável técnico. Documentos e inspeções registram as evidências da operação.

O contexto de produtos químicos também gerencia lotes, com dados de recebimento e transições próprias para inspeção, disponibilidade, reserva, armazenamento e descarte. Cada lote tem unidade e saldo (recebido, reservado, expedido e disponível). A carga pode indicar o lote (`lotId`): registrar a carga reserva a quantidade no lote, colocá-la em movimentação registra a saída e cancelar ou excluir a carga devolve a quantidade. A reserva no lote e a gravação da carga acontecem na mesma transação. Cada alteração do lote (recebimento, mudança de status, reserva, devolução e saída) fica no histórico de movimentações, consultado em `GET /chemical-products/:productId/lots/:lotId/movements`. A exclusão de produtos é lógica e pode ser revertida pela operação de restauração.

A [modelagem de dados](./docs/modelagem-de-dados.md) descreve os campos, relacionamentos e registros de auditoria. O modelo implementado está no [`schema.prisma`](./prisma/schema.prisma), com alterações em [`prisma/migrations`](./prisma/migrations).

## 8. Configuração e execução

### 8.1. Pré-requisitos

Antes de iniciar, certifique-se de ter instalado em sua máquina:

- [Node.js](https://nodejs.org/) (versão `24.x`, utilizada no Docker e no CI);
- [npm](https://www.npmjs.com/) (versão `>= 10.x`);
- [Docker](https://www.docker.com/) e [Docker Compose](https://docs.docker.com/compose/) instalados e em execução.

### 8.2. Variáveis de ambiente

O projeto utiliza um arquivo `.env` para parametrizar credenciais, portas e conexão com o banco de dados. As configurações disponíveis são:

| Variável                 | Descrição                                                                                                                                                                                                                                                        | Exemplo de configuração                                                                                    |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| `MYSQL_ROOT_PASSWORD`    | Senha do usuário root do container MySQL                                                                                                                                                                                                                         | `root_secret`                                                                                              |
| `MYSQL_USER`             | Usuário da aplicação no banco                                                                                                                                                                                                                                    | `quimovia_user`                                                                                            |
| `MYSQL_PASSWORD`         | Senha do usuário da aplicação                                                                                                                                                                                                                                    | `quimovia_pass`                                                                                            |
| `MYSQL_DATABASE`         | Nome do banco de dados                                                                                                                                                                                                                                           | `quimovia_db`                                                                                              |
| `DATABASE_URL`           | URL de conexão utilizada pelo Prisma ORM                                                                                                                                                                                                                         | `mysql://quimovia_user:quimovia_pass@localhost:3333/quimovia_db?allowPublicKeyRetrieval=true&useSSL=false` |
| `PORT`                   | Porta HTTP da API (opcional, padrão `3000`)                                                                                                                                                                                                                      | `3000`                                                                                                     |
| `JWT_SECRET`             | Segredo que assina os tokens de acesso; obrigatório, com ao menos 32 caracteres (a API não sobe sem ele)                                                                                                                                                         | gerado com `openssl rand -base64 48`                                                                       |
| `JWT_EXPIRES_IN_SECONDS` | Duração das sessões e dos tokens, em segundos (opcional, padrão `3600`)                                                                                                                                                                                          | `31536000` (1 ano) no ambiente local; `3600` em produção                                                   |
| `CORS_ORIGINS`           | Origens do front autorizadas a chamar a API pelo navegador, separadas por vírgula, com endereço completo (`*` não é aceito). Sem a variável, o CORS fica desligado e o navegador bloqueia o front. No Docker Compose, o padrão é `http://localhost:<FRONT_PORT>` | `http://localhost:3001,https://app.quimovia.com`                                                           |
| `FRONT_PORT`             | Porta do front no seu computador, só no Docker Compose com o front (opcional, padrão `3001`)                                                                                                                                                                     | `3001`                                                                                                     |
| `FRONT_CONTEXT`          | Pasta do repositório QuimoviaFront, só no Docker Compose com o front (opcional, padrão `../QuimoviaFront`)                                                                                                                                                       | `../QuimoviaFront`                                                                                         |
| `NEXT_PUBLIC_API_URL`    | Endereço da API visto pelo navegador, gravado no build do front, só no Docker Compose com o front (opcional, padrão `http://localhost:<PORT>`)                                                                                                                   | `http://localhost:3000`                                                                                    |
| `ADMIN_NAME`             | Nome do administrador inicial criado pelo seed (opcional)                                                                                                                                                                                                        | `Administrador do Sistema`                                                                                 |
| `ADMIN_EMAIL`            | E-mail do administrador inicial criado pelo seed                                                                                                                                                                                                                 | `admin@quimovia.com`                                                                                       |
| `ADMIN_LOGIN`            | Login do administrador inicial (opcional e único). O administrador entra pelo e-mail em `POST /auth/login`, pois o edital não tem rota de autenticação de administrador                                                                                          | `admin`                                                                                                    |
| `ADMIN_PASSWORD`         | Senha do administrador inicial, com ao menos 8 caracteres. **Obrigatória**: sem ela o seed é pulado                                                                                                                                                              | `Quimovia@2026` (padrão do `.env.example`; troque fora do ambiente local)                                  |

### 8.3. Execução com Docker ou ambiente local

Clone o repositório:

```bash
git clone https://github.com/TechChallengeFiap/QuimoviaApi.git
cd QuimoviaApi
```

Copie `.env.example` para `.env`:

```bash
# Linux / macOS
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

Preencha `MYSQL_*` e `JWT_SECRET` (ao menos 32 caracteres). Para gerar o segredo, use, por exemplo, `openssl rand -base64 48`. No modo local, substitua também os marcadores de `DATABASE_URL` pelas mesmas credenciais e pelo nome do banco; o arquivo `.env` não faz essa substituição automaticamente. O Docker Compose configura a conexão da API com o serviço `mysql` internamente.

O exemplo define o administrador inicial `admin@quimovia.com`, senha `Quimovia@2026`, e duração de token de 1 ano para uso local e avaliação. Ajuste esses valores para outros ambientes. A duração efetiva do token segue `JWT_EXPIRES_IN_SECONDS`.

#### Opção A: API e banco com Docker

```bash
docker compose up -d --build
docker compose ps
```

O Compose inicia o MySQL, aguarda seu healthcheck e inicia a API após aplicar as migrações e executar o seed do administrador. O MySQL deve aparecer como `healthy` e a API como `running`.

Para acompanhar a inicialização, use `docker compose logs -f api`. Para parar os serviços:

```bash
docker compose down
```

#### Opção A+: banco, API e front com um único comando

Clone o [QuimoviaFront](https://github.com/TechChallengeFiap/QuimoviaFront) ao lado desta pasta (ou aponte `FRONT_CONTEXT` para onde ele estiver) e, com o `.env` da API preenchido, execute:

```bash
docker compose --profile front up -d --build
```

| Serviço | Endereço                                  |
| :------ | :---------------------------------------- |
| Front   | http://localhost:3001                     |
| API     | http://localhost:3000 (Swagger em `/api`) |
| MySQL   | `localhost:3333`                          |

Sem `--profile front`, o comando sobe apenas banco e API, como na Opção A. Para derrubar tudo: `docker compose --profile front down`.

O front roda em outra origem (porta `3001`), por isso a API só aceita chamadas dele se o endereço estiver em `CORS_ORIGINS`; o Compose já faz isso por padrão. Se você mudar `PORT` ou `FRONT_PORT`, ajuste `CORS_ORIGINS` e `NEXT_PUBLIC_API_URL` para acompanhar e refaça o build (`--build`), pois o endereço da API é gravado no JavaScript do front durante o build.

**Como o token trafega:** o login (`POST /auth/login`) devolve o `accessToken` no corpo da resposta e o front o envia em toda chamada protegida no cabeçalho `Authorization: Bearer <token>`. A API não usa cookies de sessão, então o CORS não habilita `credentials` e libera apenas os cabeçalhos `Content-Type` e `Authorization`.

#### Opção B: banco no Docker e API local

Com o `.env` configurado para `localhost:3333`, execute:

```bash
npm install
docker compose up -d mysql
npm run migrate:generate
npm run migrate:deploy
npm run migrate:seed
npm run start:dev
```

`migrate:deploy` aplica as migrações versionadas. Use `npm run migrate:dev` ao desenvolver uma alteração no schema e criar uma nova migração. O seed não altera uma conta cujo e-mail já esteja cadastrado.

---

### 8.3.1. Administrador inicial (primeira execução)

O edital não tem rota de cadastro de administrador, então o primeiro é criado por **seed** (`prisma/seed.ts`). Sem ele, ninguém consegue cadastrar operadores e despachantes.

1. **Defina as credenciais no `.env`** (nada fica fixo no código):

   | Variável         | Obrigatória | Exemplo (`.env.example`)   |
   | :--------------- | :---------- | :------------------------- |
   | `ADMIN_EMAIL`    | sim         | `admin@quimovia.com`       |
   | `ADMIN_PASSWORD` | sim (8+)    | `Quimovia@2026`            |
   | `ADMIN_NAME`     | não         | `Administrador do Sistema` |
   | `ADMIN_LOGIN`    | não         | `admin`                    |

2. **Rode o seed:**
   - **Docker (Opções A e A+):** automático. O container da API aplica as migrações e roda o seed a cada subida (`docker/entrypoint.sh`). Confira com `docker compose logs api`: aparece `Administrador inicial criado: ...` na primeira vez e `... já está cadastrado; nada foi alterado.` nas seguintes. Sem `ADMIN_PASSWORD`, o log avisa que o seed foi pulado.
   - **Local (Opção B):** `npm run seed` (atalho de `npm run migrate:seed`), depois de `npm run migrate:deploy`.

3. **Entre como administrador:** `POST /auth/login` com `{ "email": "<ADMIN_EMAIL>", "password": "<ADMIN_PASSWORD>" }`. No front, digite o e-mail no campo "Login". Com o token, cadastre operadores (`POST /operadores`) e despachantes (`POST /despachantes`), que entram pelas rotas do edital com `login` e `senha`.

**Pode rodar quantas vezes quiser:** se o e-mail já existe, o seed não cria outro nem altera a conta (nem a senha). Para trocar a senha do administrador, use `PUT /administradores/:id`, não o `.env`.

### 8.4. Outros comandos

| Comando               | Finalidade                                   |
| --------------------- | -------------------------------------------- |
| `npm run build`       | Compila a aplicação em `dist/`.              |
| `npm run start:prod`  | Inicia a aplicação compilada.                |
| `npm run start:debug` | Inicia em modo de depuração na porta `9229`. |
| `npm run lint`        | Executa a análise estática.                  |
| `npm run typecheck`   | Verifica os tipos TypeScript.                |
| `npm run format`      | Formata os arquivos de código e testes.      |

## 9. Documentação da API e endpoints

### 9.1. Acesso e recursos

Com a aplicação em execução, acesse o [Swagger](http://localhost:3000/api), que apresenta os parâmetros, exemplos de requisição e resposta e códigos de erro. A porta padrão da API é `3000`, configurável por `PORT`.

Toda rota exige o token de acesso, menos as três de autenticação: `POST /auth/login`, `POST /operadores/autenticacao` e `POST /despachantes/autenticacao`. Para começar, faça login em `POST /auth/login` com as credenciais do administrador definidas no `.env` e informe o `accessToken` em **Authorize**. A sessão permanece válida até expirar ou ser encerrada.

| Recurso                 | Rotas principais                                                                                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação            | `POST /auth/login`, `POST /operadores/autenticacao`, `POST /despachantes/autenticacao` e `POST /auth/logout`.                                                                                        |
| Produtos químicos       | `POST`, `GET` em `/chemical-products`; `GET`, `PATCH`, `DELETE` em `/:id`; `POST /:id/activate`, `/:id/deactivate`, `/:id/block` e `/:id/restore`.                                                   |
| Documentos do produto   | `POST`, `GET` em `/chemical-products/:id/documents`; `GET`, `PATCH`, `DELETE` em `/:documentId`.                                                                                                     |
| Lotes do produto        | `POST`, `GET` em `/chemical-products/:productId/lots`; `GET`, `PATCH` em `/:lotId`; `GET /:lotId/movements` (histórico); ações de inspeção, reserva, armazenamento, liberação e descarte via `POST`. |
| Cargas químicas         | `POST`, `GET` em `/chemical-shipment`; `GET`, `PATCH`, `DELETE` em `/:id`; `PATCH /:id/status`, `/:id/release`, `/:id/block`, `/:id/cancel`; `GET /:id/transitions` e `/:id/status-history`.         |
| Inspeções               | `POST`, `GET` em `/inspections`; `GET`, `PATCH`, `DELETE` em `/:id`.                                                                                                                                 |
| Documentação das cargas | `POST`, `GET` em `/shipment-documents`; `GET`, `PATCH`, `DELETE` em `/:id`.                                                                                                                          |
| Administradores         | `GET` em `/administradores`; `PUT`, `DELETE` em `/:id`.                                                                                                                                              |
| Operadores              | `POST`, `GET` em `/operadores`; `PUT`, `DELETE` em `/:id`.                                                                                                                                           |
| Despachantes            | `POST`, `GET` em `/despachantes`; `PUT`, `DELETE` em `/:id`.                                                                                                                                         |
| Usuários                | `POST`, `GET` em `/users`; `GET`, `PATCH`, `DELETE` em `/:id`; `POST /shippers` e `PATCH /:id/role`.                                                                                                 |
| Auditoria               | `GET /logs/users`, `/logs/chemical-products`, `/logs/chemical-shipments`, `/logs/inspections` e `/logs/shipment-documents`.                                                                          |

As rotas da Fase 3 usam campos em português. Exemplo de corpo para `POST /operadores` e `POST /despachantes`:

```json
{
  "nome": "Maria Silva",
  "email": "maria.silva@quimovia.com",
  "login": "maria.silva",
  "senha": "S3nhaForte!"
}
```

As listagens aceitam `pagina` e `limite`; operadores e despachantes também podem ser filtrados por `login`. A senha é armazenada com hash e nunca aparece nas respostas.

A documentação das cargas aceita um responsável técnico opcional (`responsibleUserId`), cuja existência é validada pela aplicação. As respostas incluem seu identificador e o resumo `responsibleUser` com nome e ID. Omitir o campo na atualização preserva o vínculo; se o usuário não estiver mais disponível, o resumo retorna `null` e o identificador histórico permanece.

A [referência da API](./docs/api.md) detalha as operações, as permissões e os exemplos de uso. O Swagger apresenta as rotas e os contratos da versão em execução.

### 9.2. Controle de status das cargas

Novas cargas exigem produto ativo, quantidade maior que zero e responsável existente. Elas começam em `REGISTERED` e seguem as transições abaixo:

```mermaid
stateDiagram-v2
  state "Registrada" as REGISTERED
  state "Em análise" as ANALYZING
  state "Em inspeção" as INSPECTION
  state "Liberada" as APPROVED
  state "Bloqueada" as REPROVED
  state "Em movimentação" as IN_TRANSIT
  state "Finalizada" as COMPLETED
  state "Cancelada" as CANCELLED
  [*] --> REGISTERED : Cadastro da carga
  REGISTERED --> ANALYZING : Iniciar análise
  ANALYZING --> INSPECTION : Enviar para inspeção
  INSPECTION --> APPROVED : Liberar
  INSPECTION --> REPROVED : Bloquear carga
  APPROVED --> IN_TRANSIT : Iniciar movimentação
  IN_TRANSIT --> COMPLETED : Finalizar carga
  REGISTERED --> CANCELLED : Cancelar
  ANALYZING --> CANCELLED : Cancelar
  INSPECTION --> CANCELLED : Cancelar
  APPROVED --> CANCELLED : Cancelar
  REPROVED --> CANCELLED : Cancelar
  COMPLETED --> [*] : Estado Terminal
  CANCELLED --> [*] : Estado Terminal
```

A liberação exige documentação vinculada à carga, não marcada como `NON_COMPLIANT`, com ao menos um anexo não removido e vigente. Os dados cadastrais só podem ser alterados em `REGISTERED` ou `ANALYZING`. Cargas finalizadas ou canceladas não permitem novas transições de status.

## 10. Qualidade de software e testes

A suíte abrange domínio, casos de uso, repositórios, tratamento de erros e rotas HTTP. Os cenários incluem cadastro de produtos e cargas, validações de entrada, transições de status, liberação documental, autenticação, sessão vencida e permissão por perfil em todas as rotas. Os testes HTTP utilizam dependências substituídas.

```bash
# Testes unitários
npm test

# Verificação de tipos TypeScript
npm run typecheck

# Testes HTTP (E2E)
npm run test:e2e

# Relatório de cobertura
npm run test:cov
```

## 11. Integração contínua

O fluxo em [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) executa instalação de dependências, análise estática, geração do Prisma Client, verificação de tipos, compilação, testes unitários e E2E e publicação do relatório de cobertura.

É acionado por `push` ou `pull_request` para `main` e `develop`, além da execução manual por `workflow_dispatch`.

## 12. Equipe

| Nome                                     | RM         | GitHub                                       |
| :--------------------------------------- | :--------- | :------------------------------------------- |
| **Ygor Takashi Nishi**                   | RM: 375939 | [Perfil](https://github.com/TakashiNishii)   |
| **Matheus Felicio Brazolin**             | RM: 375006 | [Perfil](https://github.com/MatheusBrazolin) |
| **Paulo Henrique dos Santos Miliano**    | RM: 375284 | [Perfil](https://github.com/PauloMiliano)    |
| **Letícia Gabrielle Videira dos Santos** | RM: 376263 | [Perfil](https://github.com/SantosLet)       |

---

<p align="center">
  <sub>Quimovia API • FIAP Pós Tech • Tech Challenge Fases 2 e 3</sub>
</p>
