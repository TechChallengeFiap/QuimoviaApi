import { Inject, Injectable, Logger } from '@nestjs/common';
import { OPERATOR_ROLES } from '@/modules/user/domain/enums/user-role.enum.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type {
  UserPage,
  UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;

export interface ListOperatorsInput {
  /** Trecho do login a procurar, sem diferenciar maiúsculas. */
  login?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Lista os Operadores, do cadastro mais recente para o mais antigo.
 *
 * Considera os três perfis que respondem por Operador, para que os usuários
 * criados ainda na Fase 2 apareçam na listagem.
 */
@Injectable()
export class ListOperatorsUseCase {
  private readonly logger = new Logger(ListOperatorsUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  async execute(input: ListOperatorsInput = {}): Promise<UserPage> {
    try {
      return await this.users.list({
        roles: OPERATOR_ROLES,
        login: input.login,
        page: input.page ?? DEFAULT_PAGE,
        pageSize: input.pageSize ?? DEFAULT_PAGE_SIZE,
      });
    } catch (error) {
      this.logger.error(
        `Erro ao listar os operadores: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
