import { Inject, Injectable, Logger } from '@nestjs/common';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import {
  BusinessRuleError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import type { UserActionActor } from '@/modules/user/application/use-cases/users/create-user.use-case.js';
import { ADMINISTRATOR_ROLES } from './list-administrators.use-case.js';

export const LAST_ADMINISTRATOR_MESSAGE =
  'O último Administrador do Sistema ativo não pode ser excluído: sem ele ninguém consegue cadastrar usuários.';

/**
 * Exclui um Administrador do Sistema.
 *
 * Como não existe rota de cadastro de administrador — o primeiro vem do seed —,
 * excluir o último deixaria o sistema sem ninguém capaz de cadastrar usuários.
 * Por isso essa exclusão é recusada.
 */
@Injectable()
export class DeleteAdministratorUseCase {
  private readonly logger = new Logger(DeleteAdministratorUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(DeleteUserUseCase)
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  async execute(id: string, actor?: UserActionActor | null): Promise<void> {
    const administrator = await this.users.findById(id);

    if (!administrator || administrator.role !== UserRole.SYSTEM_ADMIN) {
      this.logger.error(
        `Administrador não encontrado para o identificador ${id}`,
      );
      throw new ResourceNotFoundError('Administrador', id);
    }

    if (administrator.status === UserStatus.ACTIVE) {
      await this.ensureIsNotTheLastActiveAdministrator();
    }

    await this.deleteUserUseCase.execute(id, actor);
  }

  private async ensureIsNotTheLastActiveAdministrator(): Promise<void> {
    const { total } = await this.users.list({
      roles: ADMINISTRATOR_ROLES,
      status: UserStatus.ACTIVE,
      page: 1,
      pageSize: 1,
    });

    if (total <= 1) {
      this.logger.error(LAST_ADMINISTRATOR_MESSAGE);
      throw new BusinessRuleError(LAST_ADMINISTRATOR_MESSAGE);
    }
  }
}
