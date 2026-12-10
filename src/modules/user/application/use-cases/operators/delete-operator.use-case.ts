import { Inject, Injectable, Logger } from '@nestjs/common';
import { isOperatorRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { ResourceNotFoundError } from '@/shared/domain/errors/domain.error.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import type { UserActionActor } from '@/modules/user/application/use-cases/users/create-user.use-case.js';

/**
 * Exclui um Operador. A exclusão em si (lógica, com encerramento das sessões e
 * registro na auditoria) é a mesma dos demais usuários; aqui só garantimos que
 * o alvo é mesmo um Operador.
 */
@Injectable()
export class DeleteOperatorUseCase {
  private readonly logger = new Logger(DeleteOperatorUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(DeleteUserUseCase)
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  async execute(id: string, actor?: UserActionActor | null): Promise<void> {
    const operator = await this.users.findById(id);

    if (!operator || !isOperatorRole(operator.role)) {
      this.logger.error(`Operador não encontrado para o identificador ${id}`);
      throw new ResourceNotFoundError('Operador', id);
    }

    await this.deleteUserUseCase.execute(id, actor);
  }
}
