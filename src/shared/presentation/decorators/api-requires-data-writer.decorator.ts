import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';

/** Mensagem do 403 do RolesGuard; mora aqui para o Swagger e o guard usarem a mesma. */
export const INSUFFICIENT_ROLE_MESSAGE =
  'O perfil do usuário não tem permissão para executar esta operação.';

/**
 * Documenta no Swagger o 403 das rotas que alteram dados: por padrão só
 * Operador ou Administrador podem (o Despachante só consulta), conforme o
 * RolesGuard global (#62).
 */
export function ApiRequiresDataWriter() {
  return applyDecorators(
    ApiForbiddenResponse({
      description:
        'Perfil sem permissão: o Despachante só consulta. Esta operação exige Operador ou Administrador.',
      schema: {
        example: {
          message: INSUFFICIENT_ROLE_MESSAGE,
          error: 'Forbidden',
          statusCode: HttpStatus.FORBIDDEN,
        },
      },
    }),
  );
}
