import { Inject, Injectable, Logger } from '@nestjs/common';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type {
  UserPage,
  UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;

/** Perfil que responde por Administrador do Sistema no edital da Fase 3. */
export const ADMINISTRATOR_ROLES: readonly UserRole[] = [UserRole.SYSTEM_ADMIN];

export interface ListAdministratorsInput {
  page?: number;
  pageSize?: number;
}

/** Lista os Administradores do Sistema, do mais recente para o mais antigo. */
@Injectable()
export class ListAdministratorsUseCase {
  private readonly logger = new Logger(ListAdministratorsUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
  ) {}

  async execute(input: ListAdministratorsInput = {}): Promise<UserPage> {
    try {
      return await this.users.list({
        roles: ADMINISTRATOR_ROLES,
        page: input.page ?? DEFAULT_PAGE,
        pageSize: input.pageSize ?? DEFAULT_PAGE_SIZE,
      });
    } catch (error) {
      this.logger.error(
        `Erro ao listar os administradores: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
