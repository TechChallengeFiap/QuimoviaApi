import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_ROUTE = 'isPublicRoute';
export const ALLOW_ANY_ROLE = 'allowAnyRole';

/**
 * Libera a rota sem token. O edital exige autenticação em todas as rotas,
 * exceto nas de autenticação: use só em login (`/auth/login`,
 * `/operadores/autenticacao`, `/despachantes/autenticacao`) e na verificação
 * de saúde (`GET /`), que não devolve dados.
 */
export const Public = () => SetMetadata(IS_PUBLIC_ROUTE, true);

/**
 * Exige login, mas aceita qualquer perfil mesmo numa rota que altera dados.
 * Para ações sobre a própria sessão ou conta (logout, editar o próprio
 * cadastro), em que o caso de uso já confere quem pode o quê.
 */
export const AllowAnyRole = () => SetMetadata(ALLOW_ANY_ROLE, true);
