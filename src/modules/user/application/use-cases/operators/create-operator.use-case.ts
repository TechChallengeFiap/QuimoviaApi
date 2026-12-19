import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { DEFAULT_OPERATOR_ROLE } from '@/modules/user/domain/enums/user-role.enum.js';
import { ConflictError } from '@/shared/domain/errors/domain.error.js';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import type { PasswordHasher } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import {
  AUDIT_LOG_RECORDER,
  type AuditLogRecorder,
  AuditAction,
  AuditedEntity,
} from '@/modules/audit-log/public/index.js';
import type { UserActionActor } from '@/modules/user/application/use-cases/users/create-user.use-case.js';

export interface CreateOperatorInput {
  name: string;
  email: string;
  login: string;
  password: string;
}

export const loginConflictMessage = (login: string): string =>
  `Já existe um usuário cadastrado com o login "${login}".`;

export const emailConflictMessage = (email: string): string =>
  `Já existe um usuário cadastrado com o e-mail "${email}".`;

/**
 * Cadastra um Operador (rota do edital da Fase 3).
 *
 * O perfil é sempre o canônico de Operador — quem cadastra não escolhe o
 * perfil, diferente de POST /users. O e-mail e o login são conferidos contra
 * os usuários excluídos também, porque os dois continuam reservados no banco
 * pelos índices únicos.
 */
@Injectable()
export class CreateOperatorUseCase {
  private readonly logger = new Logger(CreateOperatorUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(
    input: CreateOperatorInput,
    actor?: UserActionActor | null,
  ): Promise<User> {
    try {
      const email = input.email.trim().toLowerCase();
      const login = input.login.trim().toLowerCase();

      if (await this.users.findByEmailIncludingDeleted(email)) {
        throw new ConflictError(emailConflictMessage(email));
      }

      if (await this.users.findByLoginIncludingDeleted(login)) {
        throw new ConflictError(loginConflictMessage(login));
      }

      const operator = await this.users.create(
        User.create({
          name: input.name,
          email,
          login,
          passwordHash: await this.passwordHasher.hash(input.password),
          role: DEFAULT_OPERATOR_ROLE,
        }),
      );

      if (this.auditLogs) {
        const actorName = await this.resolveActorName(actor);

        await this.auditLogs.record({
          entityType: AuditedEntity.USER,
          entityId: operator.id,
          actorId: actor?.id ?? operator.id,
          actorName,
          action: AuditAction.CREATED,
          description: `Usuário "${actorName}" cadastrou o operador "${operator.name}" (${operator.login})`,
          details: { role: operator.role, status: operator.status },
        });
      }

      return operator;
    } catch (error) {
      this.logger.error(
        `Erro ao cadastrar o operador: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  private async resolveActorName(
    actor: UserActionActor | null | undefined,
  ): Promise<string> {
    if (actor?.name) {
      return actor.name;
    }

    if (actor?.id) {
      const actorUser = await this.users.findById(actor.id);
      if (actorUser) {
        return actorUser.name;
      }
    }

    return 'Administrador do Sistema';
  }
}
