import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Session } from '@/modules/user/domain/entities/session.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  AccessDeniedError,
  AuthenticationError,
} from '@/shared/domain/errors/domain.error.js';
import { ACCESS_TOKEN_SERVICE } from '@/modules/user/application/contracts/access-token.contract.js';
import type { AccessTokenService } from '@/modules/user/application/contracts/access-token.contract.js';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import type { PasswordHasher } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { SESSION_SETTINGS } from '@/modules/user/application/contracts/session-settings.contract.js';
import type { SessionSettings } from '@/modules/user/application/contracts/session-settings.contract.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import type { SessionRepository } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import {
  AUDIT_LOG_RECORDER,
  type AuditLogRecorder,
  AuditAction,
  AuditedEntity,
} from '@/modules/audit-log/public/index.js';
import {
  ACCOUNT_CHANGED_DURING_LOGIN_MESSAGE,
  type LoginResult,
} from './login.use-case.js';

/** A mesma mensagem para login inexistente, perfil errado e senha errada. */
export const INVALID_LOGIN_CREDENTIALS_MESSAGE = 'Login ou senha inválidos.';

export interface AuthenticateByLoginInput {
  login: string;
  password: string;
  /** Perfis aceitos pela rota; os demais recebem a mesma resposta de credencial inválida. */
  allowedRoles: readonly UserRole[];
}

/**
 * Autentica pelo login de acesso, nas rotas de autenticação do edital da
 * Fase 3 (operadores e despachantes).
 *
 * É a contraparte do LoginUseCase, que autentica pelo e-mail em POST
 * /auth/login. Cada rota informa os perfis que aceita, e um usuário de outro
 * perfil recebe a mesma resposta de um login inexistente: a rota não revela
 * quem está cadastrado em qual perfil.
 */
@Injectable()
export class AuthenticateByLoginUseCase {
  private readonly logger = new Logger(AuthenticateByLoginUseCase.name);
  private dummyPasswordHash?: Promise<string>;

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(SESSION_REPOSITORY) private readonly sessions: SessionRepository,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
    @Inject(ACCESS_TOKEN_SERVICE)
    private readonly accessTokens: AccessTokenService,
    @Inject(SESSION_SETTINGS) private readonly sessionSettings: SessionSettings,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(input: AuthenticateByLoginInput): Promise<LoginResult> {
    try {
      const user = await this.users.findByLogin(input.login);
      const roleIsAllowed = user
        ? input.allowedRoles.includes(user.role)
        : false;

      // A senha é conferida mesmo sem usuário, para que o tempo de resposta
      // não revele quais logins existem.
      const passwordMatches = await this.passwordHasher.verify(
        input.password,
        user?.passwordHash ?? (await this.getDummyPasswordHash()),
      );

      if (!user || !roleIsAllowed || !passwordMatches) {
        throw new AuthenticationError(INVALID_LOGIN_CREDENTIALS_MESSAGE);
      }

      if (!user.canAuthenticate()) {
        throw new AccessDeniedError(
          `Usuário com status ${user.status} não pode autenticar-se no sistema.`,
        );
      }

      const now = new Date();
      const session = Session.start({
        userId: user.id,
        durationInSeconds: this.sessionSettings.durationInSeconds,
        startedAt: now,
      });
      await this.sessions.create(session);

      user.registerLogin(now);

      if (!(await this.users.registerLogin(user))) {
        session.end(now);
        await this.sessions.update(session);
        throw new AccessDeniedError(ACCOUNT_CHANGED_DURING_LOGIN_MESSAGE);
      }

      if (this.auditLogs) {
        await this.auditLogs.record({
          entityType: AuditedEntity.USER,
          entityId: user.id,
          actorId: user.id,
          actorName: user.name,
          action: AuditAction.LOGGED_IN,
          description: `Usuário "${user.name}" (${user.login}) realizou login no sistema`,
        });
      }

      return {
        accessToken: await this.accessTokens.issue(
          { userId: user.id, sessionId: session.id },
          session.expiresAt,
        ),
        expiresAt: session.expiresAt,
        user,
      };
    } catch (error) {
      this.logger.error(
        `Erro ao autenticar pelo login: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  private getDummyPasswordHash(): Promise<string> {
    this.dummyPasswordHash ??= this.passwordHasher.hash(randomUUID());
    return this.dummyPasswordHash;
  }
}
