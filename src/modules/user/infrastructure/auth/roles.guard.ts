import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  DATA_WRITER_ROLES,
  type UserRole,
} from '@/modules/user/domain/enums/user-role.enum.js';
import {
  ALLOW_ANY_ROLE,
  IS_PUBLIC_ROUTE,
} from '@/modules/user/infrastructure/auth/access-policy.decorator.js';
import type { AuthenticatedRequest } from '@/modules/user/infrastructure/auth/authenticated-request.js';
import { REQUIRED_ROLES } from '@/modules/user/infrastructure/auth/roles.decorator.js';
import { MISSING_ACCESS_TOKEN_MESSAGE } from '@/shared/presentation/decorators/api-requires-authentication.decorator.js';

import { INSUFFICIENT_ROLE_MESSAGE } from '@/shared/presentation/decorators/api-requires-data-writer.decorator.js';

export { INSUFFICIENT_ROLE_MESSAGE };

/** Métodos HTTP de consulta: liberados para qualquer perfil autenticado. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Guard de autorização por perfil (RN-ACE-04). Usa o perfil atual do usuário,
 * lido pelo AuthGuard a cada requisição, então uma troca de perfil vale já na
 * próxima operação. Registrado como guard global no AppModule (#62), depois do
 * AuthGuard. Ordem das regras:
 *
 * 1. @Public(): passa.
 * 2. @Roles(...): só os perfis da lista.
 * 3. @AllowAnyRole(): qualquer perfil autenticado.
 * 4. Sem nada: consulta (GET) para todos; POST, PUT, PATCH e DELETE só para
 *    Operador ou Administrador (DATA_WRITER_ROLES), como pede o edital.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(
      REQUIRED_ROLES,
      targets,
    );

    if (roles && roles.length > 0) {
      return this.ensureRole(request, roles);
    }

    if (this.reflector.getAllAndOverride<boolean>(ALLOW_ANY_ROLE, targets)) {
      return this.ensureAuthenticated(request);
    }

    const method = request.method?.toUpperCase();
    if (!method || READ_METHODS.has(method)) {
      return true;
    }

    return this.ensureRole(request, DATA_WRITER_ROLES);
  }

  private ensureAuthenticated({ auth }: AuthenticatedRequest): boolean {
    if (!auth) {
      throw new UnauthorizedException(MISSING_ACCESS_TOKEN_MESSAGE);
    }

    return true;
  }

  private ensureRole(
    request: AuthenticatedRequest,
    roles: readonly UserRole[],
  ): boolean {
    this.ensureAuthenticated(request);

    if (!roles.includes(request.auth!.role)) {
      throw new ForbiddenException(INSUFFICIENT_ROLE_MESSAGE);
    }

    return true;
  }
}
