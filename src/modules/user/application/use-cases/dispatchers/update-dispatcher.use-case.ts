import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { isDispatcherRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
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
import { emailConflictMessage } from '@/modules/user/application/use-cases/operators/create-operator.use-case.js';

export interface UpdateDispatcherInput {
  name?: string;
  email?: string;
  password?: string;
}

/**
 * Atualiza um Despachante. O login não é alterável: é a credencial de acesso e
 * serve de identificador estável para o front. O perfil também não muda aqui —
 * para isso existe PATCH /users/{id}/role.
 */
@Injectable()
export class UpdateDispatcherUseCase {
  private readonly logger = new Logger(UpdateDispatcherUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(
    id: string,
    input: UpdateDispatcherInput,
    actor?: UserActionActor | null,
  ): Promise<User> {
    try {
      const dispatcher = await this.findDispatcher(id);

      if (input.email !== undefined) {
        const email = input.email.trim().toLowerCase();
        const owner = await this.users.findByEmailIncludingDeleted(email);

        if (owner && owner.id !== dispatcher.id) {
          throw new ConflictError(emailConflictMessage(email));
        }

        dispatcher.changeEmail(email);
      }

      if (input.name !== undefined) {
        dispatcher.rename(input.name);
      }

      if (input.password !== undefined) {
        dispatcher.changePassword(await this.passwordHasher.hash(input.password));
      }

      const updated = await this.users.update(dispatcher);

      if (this.auditLogs) {
        const actorName = actor?.name ?? 'Administrador do Sistema';

        await this.auditLogs.record({
          entityType: AuditedEntity.USER,
          entityId: updated.id,
          actorId: actor?.id ?? updated.id,
          actorName,
          action: AuditAction.UPDATED,
          description: `Usuário "${actorName}" atualizou o despachante "${updated.name}" (${updated.login})`,
        });
      }

      return updated;
    } catch (error) {
      this.logger.error(
        `Erro ao atualizar o despachante com id ${id}: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  /**
   * Um usuário que não é Despachante responde 404 nesta rota: para quem consulta
   * /despachantes, ele não existe.
   */
  private async findDispatcher(id: string): Promise<User> {
    const user = await this.users.findById(id);

    if (!user || !isDispatcherRole(user.role)) {
      throw new ResourceNotFoundError('Despachante', id);
    }

    return user;
  }
}
