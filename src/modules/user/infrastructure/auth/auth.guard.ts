import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ValidateSessionUseCase } from '@/modules/user/application/use-cases/auth/validate-session.use-case.js';
import { AuthenticationError } from '@/shared/domain/errors/domain.error.js';
import { MISSING_ACCESS_TOKEN_MESSAGE } from '@/shared/presentation/decorators/api-requires-authentication.decorator.js';
import type { AuthenticatedRequest } from '@/modules/user/infrastructure/auth/authenticated-request.js';
import { IS_PUBLIC_ROUTE } from '@/modules/user/infrastructure/auth/access-policy.decorator.js';

/**
 * Guard de autenticação (RN-GER-01): exige o token de acesso de uma sessão
 * ativa. Registrado como guard global no AppModule (#62), vale para todas as
 * rotas, menos as marcadas com @Public(). Também pode ser usado com
 * @UseGuards(AuthGuard) num módulo isolado (testes de módulo).
 *
 * Responde 401 por conta própria, sem depender dos filtros de exceção de
 * cada controller.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(ValidateSessionUseCase)
    private readonly validateSessionUseCase: ValidateSessionUseCase,
    @Optional() @Inject(Reflector) private readonly reflector?: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isPublic(context)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    // O guard global já validou a sessão; um @UseGuards(AuthGuard) local não repete a consulta.
    if (request.auth) {
      return true;
    }

    const token = AuthGuard.extractBearerToken(request.headers.authorization);

    if (!token) {
      throw new UnauthorizedException(MISSING_ACCESS_TOKEN_MESSAGE);
    }

    try {
      request.auth = await this.validateSessionUseCase.execute(token);
      return true;
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw new UnauthorizedException(error.message);
      }

      throw error;
    }
  }

  private isPublic(context: ExecutionContext): boolean {
    return (
      this.reflector?.getAllAndOverride<boolean | undefined>(IS_PUBLIC_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }

  /** Lê o token do cabeçalho "Authorization: Bearer <token>". */
  static extractBearerToken(header?: string): string | null {
    const [scheme, token, ...rest] = header?.trim().split(/\s+/) ?? [];

    if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
      return null;
    }

    return token;
  }
}
