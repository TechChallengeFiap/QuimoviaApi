import { Inject, Injectable, Logger } from '@nestjs/common';
import { DISPATCHER_ROLES } from '@/modules/user/domain/enums/user-role.enum.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type {
  UserPage,
  UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;

export interface ListDispatchersInput {
  /** Trecho do login a procurar, sem diferenciar maiúsculas. */
  login?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Lista os Despachantes, do cadastro mais recente para o mais antigo.
 *
 * Inclui os embarcadores que se cadastraram sozinhos em POST /users/shippers,
 * que têm o mesmo perfil e aparecem com o login nulo.
 */
@Injectable()
export class ListDispatchersUseCase {
  private readonly logger = new Logger(ListDispatchersUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  async execute(input: ListDispatchersInput = {}): Promise<UserPage> {
    try {
      return await this.users.list({
        roles: DISPATCHER_ROLES,
        login: input.login,
        page: input.page ?? DEFAULT_PAGE,
        pageSize: input.pageSize ?? DEFAULT_PAGE_SIZE,
      });
    } catch (error) {
      this.logger.error(
        `Erro ao listar os despachantes: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
