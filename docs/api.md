# Referência da API

Consulte o [Swagger](http://localhost:3000/api) com a aplicação em execução.

As regras e o diagrama do ciclo de vida estão no [controle de status das cargas](../README.md#92-controle-de-status-das-cargas).

## Exemplos de requisição e resposta

### 1. Consulta de transições permitidas

```http
GET /chemical-shipment/326d18f1-f7a5-40ae-9e3d-b32f085bfca7/transitions
```

**Resposta (200 OK):**

```json
{
  "shipmentId": "326d18f1-f7a5-40ae-9e3d-b32f085bfca7",
  "currentStatus": "REGISTERED",
  "currentStatusLabel": "Registrada",
  "isTerminal": false,
  "allowedTransitions": [
    { "status": "ANALYZING", "label": "Em análise" },
    { "status": "CANCELLED", "label": "Cancelada" }
  ]
}
```

### 2. Alteração de status

```http
PATCH /chemical-shipment/326d18f1-f7a5-40ae-9e3d-b32f085bfca7/status
Content-Type: application/json

{
  "status": "ANALYZING"
}
```

**Resposta resumida (200 OK):**

```json
{
  "id": "326d18f1-f7a5-40ae-9e3d-b32f085bfca7",
  "productId": "88733221-39fe-4ef9-8cc5-4e7cb803ba91",
  "quantityProduct": 100,
  "status": "ANALYZING",
  "responsibleUserId": "f12ca16e-5fa7-4a0f-ba10-8b29df939ac1",
  "documentsIds": "doc-fispq-2026",
  "createdAt": "2026-10-24T12:00:00.000Z",
  "updatedAt": "2026-10-24T12:05:00.000Z"
}
```

### 3. Tentativa de liberação sem documentação suficiente

```http
PATCH /chemical-shipment/326d18f1-f7a5-40ae-9e3d-b32f085bfca7/release
```

**Resposta de erro de negócio (422 Unprocessable Entity):**

```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "message": "Uma carga não pode ser liberada sem documentação obrigatória."
}
```

## Códigos de erro HTTP

| Código                     | Significado            | Quando Ocorre                                                                                                        |
| :------------------------- | :--------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `400 Bad Request`          | Validação de entrada   | Campos obrigatórios ausentes, formato ou tipo inválido e valores fora dos limites definidos no DTO.                  |
| `401 Unauthorized`         | Não autenticado        | Token JWT expirado/inválido, ou ausência de token em uma rota que exige autenticação.                                |
| `403 Forbidden`            | Não Autorizado         | Usuário autenticado não possui papel operacional permitido para executar a ação.                                     |
| `404 Not Found`            | Recurso Não Encontrado | Identificador de carga química, usuário responsável ou produto químico não localizado.                               |
| `409 Conflict`             | Conflito               | Código ou e-mail já cadastrado, conflito de atualização ou edição documental fora da preparação.                     |
| `422 Unprocessable Entity` | Regra de negócio       | Transição de status proibida, tentativa de liberação sem documentação suficiente ou movimentação de carga bloqueada. |

## Autenticação (`/auth`)

- `POST /auth/login` — Confere e-mail e senha, inicia uma sessão e devolve o token de acesso (`401` para credenciais inválidas e `403` para conta inativa ou bloqueada).
- `POST /auth/logout` — Encerra a sessão do token enviado, que deixa de valer na hora.

Bloquear, inativar ou excluir um usuário encerra as sessões dele, e reativar a conta não as reativa: é preciso fazer login de novo.

**Toda rota exige o token de acesso** (`Authorization: Bearer <token>`), menos as três rotas de autenticação: `POST /auth/login`, `POST /operadores/autenticacao` e `POST /despachantes/autenticacao`. A documentação interativa (Swagger, em `/api`) também fica aberta, para quem for testar conseguir fazer o login. Sem token, ou com token inválido ou expirado, a resposta é `401`.

Com o token, a regra padrão é a do edital:

- **Consultas** (`GET`): qualquer perfil autenticado.
- **Alterações** (`POST`, `PUT`, `PATCH`, `DELETE`): só **Operador** ou **Administrador**. O **Despachante** só consulta e recebe `403`.

Algumas rotas têm regra própria, descrita na seção de cada uma: gestão de usuários, administradores e auditoria são privativas do Administrador; o logout e a edição dos próprios dados (`PATCH /users/:id`) aceitam qualquer perfil. A matriz completa está em [Perfis e permissões](arquitetura/03-perfis-e-permissoes.md#6-matriz-de-permissões-62).

Formato padrão dos erros de acesso:

```json
{ "message": "Token de acesso não informado. Envie o cabeçalho Authorization: Bearer <token>.", "error": "Unauthorized", "statusCode": 401 }
{ "message": "O perfil do usuário não tem permissão para executar esta operação.", "error": "Forbidden", "statusCode": 403 }
```

## Produtos químicos (`/chemical-products`)

- `POST /chemical-products` — Cadastra um produto; o status padrão é `UNDER_ANALYSIS`.
- `GET /chemical-products` — Lista produtos com filtros e paginação.
- `GET /chemical-products/:id` — Consulta um produto.
- `PATCH /chemical-products/:id` — Atualiza dados cadastrais.
- `PATCH /chemical-products/:id/status` — Altera o status, incluindo ativação e inativação. Somente produtos `ACTIVE` podem ser usados em novas cargas.
- `DELETE /chemical-products/:id` — Solicita a remoção do produto; para inativar sem excluir, utilize a rota de status ou `/deactivate`.
- `POST /chemical-products/:id/activate`, `/deactivate`, `/block` e `/restore` — Ativa, inativa, bloqueia ou restaura um produto excluído.

Os documentos do produto são gerenciados em `/chemical-products/:id/documents`, com `POST` e `GET` na coleção e `GET`, `PATCH` e `DELETE` em `/:documentId`. Esses documentos são distintos da documentação da carga usada na liberação.

## Lotes do produto (`/chemical-products/:productId/lots`)

Cada lote tem unidade e saldo: recebido, reservado, expedido e disponível. Registrar uma carga com `lotId` reserva a quantidade; colocá-la em movimentação registra a saída; cancelar ou excluir a carga devolve a quantidade ao lote.

- `POST /chemical-products/:productId/lots` — Registra o recebimento de um lote.
- `GET /chemical-products/:productId/lots` — Lista os lotes do produto, com paginação e filtro por status.
- `GET /chemical-products/:productId/lots/:lotId` — Consulta um lote.
- `GET /chemical-products/:productId/lots/:lotId/movements` — Histórico de movimentações, do mais recente ao mais antigo.
- `PATCH /chemical-products/:productId/lots/:lotId` — Corrige os dados do lote durante a conferência.
- `POST /chemical-products/:productId/lots/:lotId/<ação>` — Muda o status. Ações: `start-inspection`, `approve`, `reserve`, `cancel-reservation`, `store`, `withdraw-from-storage`, `quarantine`, `release-from-quarantine`, `release`, `expire` e `dispose`.

## Cargas químicas (`/chemical-shipment`)

- `POST /chemical-shipment` — Registra uma nova carga química (status inicial `REGISTERED`).
- `GET /chemical-shipment` — Lista cargas químicas com paginação e filtros (`status`, `productId`, `responsibleUserId`, `documentsIds`).
- `GET /chemical-shipment/:id` — Retorna os detalhes de uma carga química pelo ID.
- `GET /chemical-shipment/:id/transitions` — Consulta as opções de transição válidas para o status atual da carga.
- `GET /chemical-shipment/:id/status-history` — Histórico de status da carga, do registro à última mudança, com quem fez e quando. Lido da auditoria e aberto a todos os perfis.
- `PATCH /chemical-shipment/:id` — Atualiza o produto químico associado, o responsável técnico, a referência documental e a quantidade da carga. Permitido nos status `REGISTERED` e `ANALYZING`.
- `PATCH /chemical-shipment/:id/status` — Altera o status da carga respeitando as transições permitidas.
- `PATCH /chemical-shipment/:id/release` — Libera a carga química (`APPROVED`), consultando a documentação associada à carga.
- `PATCH /chemical-shipment/:id/block` — Bloqueia a carga química (`REPROVED`) a partir do status de inspeção.
- `PATCH /chemical-shipment/:id/cancel` — Cancela a carga química a partir dos status permitidos.
- `DELETE /chemical-shipment/:id` — Realiza a exclusão lógica da carga química.

## Inspeções portuárias (`/inspections`)

- `POST /inspections` — Registra nova inspeção técnica para a carga total ou item específico.
- `GET /inspections` — Lista inspeções cadastradas com filtros de status e escopo.
- `GET /inspections/:id` — Consulta o resultado e detalhes de uma inspeção por identificador.
- `PATCH /inspections/:id` — Atualiza o status (`IN_PROGRESS`, `COMPLETED`) e resultado dos itens (`COMPLIANT`, `NON_COMPLIANT`).
- `DELETE /inspections/:id` — Remove uma inspeção pendente.

## Documentação das cargas (`/shipment-documents`)

- `POST /shipment-documents` — Cadastra a documentação da carga em preparação, com anexos opcionais.
- `GET /shipment-documents` — Lista documentos com paginação e filtros por carga, embarcador e status.
- `GET /shipment-documents/:id` — Consulta o documento e o histórico dos anexos.
- `PATCH /shipment-documents/:id` — Adiciona, substitui ou remove anexos enquanto o documento está em preparação.
- `DELETE /shipment-documents/:id` — Exclui a documentação em preparação.

## Usuários e acessos (`/users`)

Cadastrar usuários internos, remover e trocar o perfil de usuários exige o token de um Administrador do Sistema (`401` sem token e `403` para os outros perfis). Na edição, o administrador altera qualquer usuário, e os demais perfis só os próprios dados, sem poder se bloquear. O cadastro de embarcadores (`POST /users/shippers`) exige o token de um Operador ou Administrador, como as demais alterações. As consultas (`GET /users` e `GET /users/:id`) exigem qualquer sessão ativa.

Nenhuma resposta da API devolve o hash da senha: a entidade só o entrega ao repositório, por um método próprio de persistência. Todas as respostas trazem o campo `login`, nulo para os usuários cadastrados antes das rotas do edital.

- `POST /users` — Cadastra operador, fiscal ou responsável técnico com hash seguro de senha. Aceita `login` opcional, único entre todos os usuários, inclusive os excluídos (`409` se já estiver em uso).
- `POST /users/shippers` — Cadastro do embarcador, feito por um Operador ou Administrador logado: o perfil é sempre `SHIPPER_DRIVER` e a conta já nasce ativa; enviar `role` ou `status` retorna `400`, e o e-mail de um usuário excluído retorna `409` (só o administrador reativa a conta).
- `GET /users` — Lista usuários cadastrados com suporte a busca por e-mail, perfil e status.
- `GET /users/:id` — Busca informações cadastrais do usuário.
- `PATCH /users/:id` — Atualiza nome, e-mail, senha ou status (`ACTIVE`, `INACTIVE`, `BLOCKED`).
- `PATCH /users/:id/role` — Troca o perfil de acesso do usuário (só o administrador).
- `DELETE /users/:id` — Exclui o usuário logicamente (`isDeleted` e `deletedAt`): ele some das buscas e da listagem e perde o acesso, mas o registro é mantido. Cadastrar de novo o mesmo e-mail em `POST /users` reativa esse registro, com o mesmo id.

## Administradores (`/administradores`)

Rotas do edital da Fase 3, todas privativas do Administrador do Sistema (`401` sem token e `403` para os outros perfis). Não existe rota de cadastro: o primeiro administrador vem do seed e os demais saem de `PATCH /users/:id/role`.

- `GET /administradores` — Lista paginada (`pagina`, `limite` de até 100), do cadastro mais recente para o mais antigo.
- `PUT /administradores/:id` — Atualiza `nome`, `email` e `senha`, todos opcionais. O login não é alterável. Um usuário que não é administrador responde `404`.
- `DELETE /administradores/:id` — Exclusão lógica, com as sessões encerradas. O **último administrador ativo não pode ser excluído** (`422`): sem ele ninguém conseguiria cadastrar usuários.

## Operadores (`/operadores`)

Rotas do edital da Fase 3, com os campos de entrada em português (`nome`, `email`, `login`, `senha`). O cadastro, a alteração e a exclusão são privativos do Administrador do Sistema (`401` sem token e `403` para os outros perfis); a listagem exige qualquer sessão ativa e a autenticação é pública.

O perfil gravado é sempre `PORT_OPERATOR`, o valor canônico de Operador — ver [Perfis e permissões](./arquitetura/03-perfis-e-permissoes.md). A listagem também traz os operadores criados na Fase 2 com os perfis `TECHNICAL_MANAGER` e `OPERATIONS_MANAGER`.

- `POST /operadores` — Cadastra um operador. O `login` e o `email` são únicos no sistema, inclusive entre os cadastros excluídos (`409`). O `login` aceita letras, números, ponto, hífen e sublinhado, de 3 a 60 caracteres.
- `GET /operadores` — Lista os operadores, com `pagina`, `limite` (máximo 100) e filtro por trecho do `login`. A resposta traz `items`, `total`, `pagina` e `limite`.
- `PUT /operadores/:id` — Atualiza `nome`, `email` e `senha` (todos opcionais). O `login` não é alterável, por ser a credencial de acesso. Um usuário que não é operador responde `404`.
- `DELETE /operadores/:id` — Exclui o operador logicamente, encerrando as sessões dele. O `login` continua reservado.
- `POST /operadores/autenticacao` — Autentica com `{ login, senha }` e devolve `accessToken`, `tokenType`, `expiresAt` e `user`, como `POST /auth/login`. Credencial inválida responde `401`, com a mesma mensagem para login inexistente, senha errada e usuário de outro perfil; conta inativa ou bloqueada responde `403`. O logout continua em `POST /auth/logout`.

## Despachantes (`/despachantes`)

Rotas do edital da Fase 3. O despachante é o perfil somente leitura (`SHIPPER_DRIVER`). Cadastrar, alterar e excluir cabe ao Administrador do Sistema e aos Operadores (`401` sem token e `403` para os demais perfis); a listagem exige apenas sessão ativa, e a autenticação é pública.

- `POST /despachantes` — `nome`, `email`, `login` e `senha`. O perfil gravado é sempre `SHIPPER_DRIVER`; login e e-mail são únicos, inclusive entre os excluídos (`409`).
- `GET /despachantes` — Lista paginada (`pagina`, `limite` de até 100) com filtro por trecho do `login`. Inclui os embarcadores que se cadastraram sozinhos em `POST /users/shippers`, que aparecem com o login nulo.
- `PUT /despachantes/:id` — Atualiza `nome`, `email` e `senha`, todos opcionais. O login não é alterável.
- `DELETE /despachantes/:id` — Exclusão lógica, com as sessões encerradas.
- `POST /despachantes/autenticacao` — Pública. Recebe `{ login, senha }` e devolve `accessToken`, `tokenType`, `expiresAt` e `user`, no mesmo formato de `POST /auth/login`. Login de outro perfil responde `401`, igual a um login inexistente.

## Auditoria (`/logs`)

As consultas exigem uma sessão ativa com perfil `SYSTEM_ADMIN`:

- `GET /logs/users` — Histórico de ações em usuários.
- `GET /logs/chemical-products` — Histórico de produtos químicos.
- `GET /logs/chemical-shipments` — Histórico de cargas químicas.
- `GET /logs/inspections` — Histórico de inspeções.
- `GET /logs/shipment-documents` — Histórico da documentação das cargas.

As listagens aceitam filtros por entidade e autor e possuem paginação. A auditoria registra ações do negócio; os logs de execução utilizam o `Logger` do NestJS nos fluxos que o adotam, sem uma plataforma externa de monitoramento configurada.
