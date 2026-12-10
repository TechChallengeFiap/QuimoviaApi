# Perfis de acesso — mapeamento da Fase 3 para os perfis da Fase 2

Decisão que fecha a issue [#57](https://github.com/TechChallengeFiap/QuimoviaApi/issues/57). Vale para a API e para o front ([QuimoviaFront](https://github.com/TechChallengeFiap/QuimoviaFront)).

| Documento | Pergunta que responde |
| --- | --- |
| [01 — Fundamentos e decisões](./01-fundamentos-e-decisoes.md) | Por que a arquitetura é assim? |
| [02 — Organização e aplicação no projeto](./02-organizacao-e-aplicacao.md) | Onde cada arquivo fica? |
| **03 — Perfis e permissões** (este) | Quem é quem entre os perfis do edital e os perfis que já existem no código? |

## 1. O problema

O edital da Fase 3 trabalha com três perfis: **Administrador**, **Operador** e **Despachante**.

A API nasceu na Fase 2 com cinco, em `src/modules/user/domain/enums/user-role.enum.ts`:

```ts
export enum UserRole {
  PORT_OPERATOR = 'PORT_OPERATOR',
  SHIPPER_DRIVER = 'SHIPPER_DRIVER',
  TECHNICAL_MANAGER = 'TECHNICAL_MANAGER',
  OPERATIONS_MANAGER = 'OPERATIONS_MANAGER',
  SYSTEM_ADMIN = 'SYSTEM_ADMIN',
}
```

São três de um lado e cinco do outro. Sem uma regra escrita, cada issue de rota de usuário (#58 a #62) e cada tela do front decidiria a sua própria, e elas não bateriam.

## 2. Decisão

**O enum continua com os cinco valores.** Nenhuma migration, nenhum dado da Fase 2 invalidado, nenhum contrato existente quebrado.

O de-para é este:

| Perfil do edital (Fase 3) | Valor em `UserRole` | Observação |
| :--- | :--- | :--- |
| **Administrador** | `SYSTEM_ADMIN` | Único que cadastra operadores e despachantes. É o perfil do administrador criado pelo seed. |
| **Operador** | `PORT_OPERATOR` | Valor **canônico**: é o que `POST /operadores` passa a gravar. |
| **Despachante** | `SHIPPER_DRIVER` | Já é o perfil que o cadastro público do embarcador grava hoje (`register-shipper.use-case.ts`). |

### Os dois perfis que sobram

`TECHNICAL_MANAGER` e `OPERATIONS_MANAGER` são **legado da Fase 2**:

- **Contam como Operador** para efeito de permissão. Onde uma rota exigir "Operador", as três constantes (`PORT_OPERATOR`, `TECHNICAL_MANAGER`, `OPERATIONS_MANAGER`) valem.
- **Não são emitidos em cadastros novos.** As rotas da Fase 3 só gravam `SYSTEM_ADMIN`, `PORT_OPERATOR` ou `SHIPPER_DRIVER`.
- **Não são removidos do enum.** Já existem registros e testes da Fase 2 com esses valores; apagá-los custaria migration e retrabalho sem ganho nenhum para a entrega.

## 3. O que chega no token

**Nada muda no contrato atual.** O campo `role` da sessão continua carregando o valor de `UserRole`, cru, como hoje:

```ts
// validate-session.use-case.ts
return { userId: user.id, sessionId: session.id, role: user.role };
```

Ou seja, o front recebe `SYSTEM_ADMIN`, `PORT_OPERATOR`, `SHIPPER_DRIVER`, `TECHNICAL_MANAGER` ou `OPERATIONS_MANAGER` — nunca `ADMIN`, `OPERADOR` ou `DESPACHANTE`.

A tradução para o vocabulário do edital é responsabilidade da interface. Foi decidido assim porque o valor do `role` já está gravado no banco e em sessões ativas: traduzir na API exigiria migration e quebraria os tokens em uso.

## 4. O que isso significa para o front

O front já implementa exatamente este mapeamento em `src/features/auth/roles.ts`, e o arquivo marca a si mesmo como provisório até esta decisão existir. Com este documento, **o mapa dele está confirmado e não precisa mudar**:

| `role` vindo da API | `AppRole` no front |
| :--- | :--- |
| `SYSTEM_ADMIN` | `ADMIN` |
| `PORT_OPERATOR` | `OPERATOR` |
| `TECHNICAL_MANAGER` | `OPERATOR` |
| `OPERATIONS_MANAGER` | `OPERATOR` |
| `SHIPPER_DRIVER` | `DISPATCHER` |

A regra de perfil desconhecido virar `DISPATCHER` (somente leitura, o mais restrito) também fica confirmada: é o comportamento seguro.

## 5. Consequências

- **#58** (campo `login`): grava `PORT_OPERATOR` ou `SHIPPER_DRIVER`, nunca os dois perfis de legado.
- **#59, #60, #61** (rotas de administradores, operadores e despachantes): cada rota opera sobre o `UserRole` da sua linha na tabela da seção 2. `POST /operadores` cria `PORT_OPERATOR`; `POST /despachantes` cria `SHIPPER_DRIVER`.
- **#62** (matriz de permissões): onde a regra for "Operador", o `@Roles(...)` lista os três valores equivalentes. A matriz completa de quem acessa o quê é escopo da #62, não deste documento.
- **Front**: nenhuma alteração necessária. O `NEXT_PUBLIC_AUTH_MODE` continua em `legacy` até as rotas de autenticação do edital existirem na `develop` da API (#60 e #61).
