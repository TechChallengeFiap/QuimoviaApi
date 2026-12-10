import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { DEFAULT_DISPATCHER_ROLE } from '@/modules/user/domain/enums/user-role.enum.js';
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
import {
  emailConflictMessage,
  loginConflictMessage,
} from '@/modules/user/application/use-cases/operators/create-operator.use-case.js';

export interface CreateDispatcherInput {
  name: string;
  email: string;
  login: string;
  password: string;
}

/**
 * Cadastra um Despachante (rota do edital da Fase 3).
 *
 * O despachante é o perfil somente leitura: quem o cadastra não escolhe o
 * perfil, diferente de POST /users. O e-mail e o login são conferidos contra
 * os usuários excluídos também, porque os dois continuam reservados no banco
 * pelos índices únicos.
 *
 * Diferente do cadastro público em POST /users/shippers, aqui o despachante é
 * criado por um Operador ou pelo Administrador, já com login de acesso.
 */
@Injectable()
export class CreateDispatcherUseCase {
  private readonly logger = new Logger(CreateDispatcherUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(
    input: CreateDispatcherInput,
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

      const dispatcher = await this.users.create(
        User.create({
          name: input.name,
          email,
          login,
          passwordHash: await this.passwordHasher.hash(input.password),
          role: DEFAULT_DISPATCHER_ROLE,
        }),
      );

      if (this.auditLogs) {
        const actorName = await this.resolveActorName(actor);

        await this.auditLogs.record({
          entityType: AuditedEntity.USER,
          entityId: dispatcher.id,
          actorId: actor?.id ?? dispatcher.id,
          actorName,
          action: AuditAction.CREATED,
          description: `Usuário "${actorName}" cadastrou o despachante "${dispatcher.name}" (${dispatcher.login})`,
          details: { role: dispatcher.role, status: dispatcher.status },
        });
      }

      return dispatcher;
    } catch (error) {
      this.logger.error(
        `Erro ao cadastrar o despachante: ${error instanceof Error ? error.message : String(error)}`,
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
