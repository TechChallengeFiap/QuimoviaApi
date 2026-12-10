import { Inject, Injectable, Logger } from '@nestjs/common';
import { isDispatcherRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import type { UserActionActor } from '@/modules/user/application/use-cases/users/create-user.use-case.js';

/**
 * Exclui um Despachante. A exclusão em si (lógica, com encerramento das sessões e
 * registro na auditoria) é a mesma dos demais usuários; aqui só garantimos que
 * o alvo é mesmo um Despachante.
 */
@Injectable()
export class DeleteDispatcherUseCase {
  private readonly logger = new Logger(DeleteDispatcherUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(DeleteUserUseCase)
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  async execute(id: string, actor?: UserActionActor | null): Promise<void> {
    const dispatcher = await this.users.findById(id);

    if (!dispatcher || !isDispatcherRole(dispatcher.role)) {
      this.logger.error(`Despachante não encontrado para o identificador ${id}`);
      throw new ResourceNotFoundError('Despachante', id);
    }

    await this.deleteUserUseCase.execute(id, actor);
  }
}
