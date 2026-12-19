import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { isOperatorRole } from '@/modules/user/domain/enums/user-role.enum.js';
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
import { emailConflictMessage } from './create-operator.use-case.js';

export interface UpdateOperatorInput {
  name?: string;
  email?: string;
  password?: string;
}

/**
 * Atualiza um Operador. O login não é alterável: é a credencial de acesso e
 * serve de identificador estável para o front. O perfil também não muda aqui —
 * para isso existe PATCH /users/{id}/role.
 */
@Injectable()
export class UpdateOperatorUseCase {
  private readonly logger = new Logger(UpdateOperatorUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly passwordHasher: PasswordHasher,
    @Optional()
    @Inject(AUDIT_LOG_RECORDER)
    private readonly auditLogs?: AuditLogRecorder,
  ) {}

  async execute(
    id: string,
    input: UpdateOperatorInput,
    actor?: UserActionActor | null,
  ): Promise<User> {
    try {
      const operator = await this.findOperator(id);

      if (input.email !== undefined) {
        const email = input.email.trim().toLowerCase();
        const owner = await this.users.findByEmailIncludingDeleted(email);

        if (owner && owner.id !== operator.id) {
          throw new ConflictError(emailConflictMessage(email));
        }

        operator.changeEmail(email);
      }

      if (input.name !== undefined) {
        operator.rename(input.name);
      }

      if (input.password !== undefined) {
        operator.changePassword(await this.passwordHasher.hash(input.password));
      }

      const updated = await this.users.update(operator);

      if (this.auditLogs) {
        const actorName = actor?.name ?? 'Administrador do Sistema';

        await this.auditLogs.record({
          entityType: AuditedEntity.USER,
          entityId: updated.id,
          actorId: actor?.id ?? updated.id,
          actorName,
          action: AuditAction.UPDATED,
          description: `Usuário "${actorName}" atualizou o operador "${updated.name}" (${updated.login})`,
        });
      }

      return updated;
    } catch (error) {
      this.logger.error(
        `Erro ao atualizar o operador com id ${id}: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }

  /**
   * Um usuário que não é Operador responde 404 nesta rota: para quem consulta
   * /operadores, ele não existe.
   */
  private async findOperator(id: string): Promise<User> {
    const user = await this.users.findById(id);

    if (!user || !isOperatorRole(user.role)) {
      throw new ResourceNotFoundError('Operador', id);
    }

    return user;
  }
}
