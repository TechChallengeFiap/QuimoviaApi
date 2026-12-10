import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import {
  DeleteAdministratorUseCase,
  LAST_ADMINISTRATOR_MESSAGE,
} from '@/modules/user/application/use-cases/administrators/delete-administrator.use-case.js';
import { ListAdministratorsUseCase } from '@/modules/user/application/use-cases/administrators/list-administrators.use-case.js';
import { UpdateAdministratorUseCase } from '@/modules/user/application/use-cases/administrators/update-administrator.use-case.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import {
  BusinessRuleError,
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { PasswordHasherMock } from '../../../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../../../mocks/session-repository.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('casos de uso de administradores', () => {
  let users: UserRepositoryMock;
  let sessions: SessionRepositoryMock;
  let list: ListAdministratorsUseCase;
  let update: UpdateAdministratorUseCase;
  let remove: DeleteAdministratorUseCase;

  function createUser(
    name: string,
    email: string,
    role: UserRole,
    status: UserStatus = UserStatus.ACTIVE,
  ): Promise<User> {
    return users.create(
      User.create({
        name,
        email,
        passwordHash: 'hash:S3nhaForte!',
        role,
        status,
      }),
    );
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    users = new UserRepositoryMock();
    sessions = new SessionRepositoryMock();
    list = new ListAdministratorsUseCase(users);
    update = new UpdateAdministratorUseCase(users, new PasswordHasherMock());
    remove = new DeleteAdministratorUseCase(
      users,
      new DeleteUserUseCase(users, sessions),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('ListAdministratorsUseCase', () => {
    it('lista apenas os administradores', async () => {
      await createUser('Ana Admin', 'ana@quimovia.com', UserRole.SYSTEM_ADMIN);
      await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      const page = await list.execute();

      expect(page.total).toBe(1);
      expect(page.items[0].name).toBe('Ana Admin');
    });

    it('usa a paginação padrão quando nada é informado', async () => {
      const page = await list.execute();

      expect(page).toMatchObject({ page: 1, pageSize: 20 });
    });

    it('respeita a página e o limite informados', async () => {
      await createUser('Ana Admin', 'ana@quimovia.com', UserRole.SYSTEM_ADMIN);
      await createUser(
        'Bruno Admin',
        'bruno@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      const page = await list.execute({ page: 2, pageSize: 1 });

      expect(page.items).toHaveLength(1);
      expect(page.total).toBe(2);
    });
  });

  describe('UpdateAdministratorUseCase', () => {
    it('atualiza nome, e-mail e senha', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      const updated = await update.execute(admin.id, {
        name: 'Ana Souza',
        email: 'Ana.Souza@Quimovia.com',
        password: 'N0vaS3nhaForte!',
      });

      expect(updated.name).toBe('Ana Souza');
      expect(updated.email).toBe('ana.souza@quimovia.com');
      expect(updated.passwordHash).toBe('hash:N0vaS3nhaForte!');
    });

    it('recusa um e-mail que já é de outro usuário', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );
      await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      await expect(
        update.execute(admin.id, { email: 'maria@quimovia.com' }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('não encontra um usuário que não é administrador', async () => {
      const operator = await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      await expect(
        update.execute(operator.id, { name: 'Maria Souza' }),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });
  });

  describe('DeleteAdministratorUseCase', () => {
    it('não encontra um usuário que não é administrador', async () => {
      const operator = await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      await expect(remove.execute(operator.id)).rejects.toBeInstanceOf(
        ResourceNotFoundError,
      );
    });

    it('recusa a exclusão do último administrador ativo', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      await expect(remove.execute(admin.id)).rejects.toThrow(
        new BusinessRuleError(LAST_ADMINISTRATOR_MESSAGE),
      );
      expect((await users.findById(admin.id))?.isDeleted).toBe(false);
    });

    it('exclui o administrador quando ainda resta outro ativo', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );
      await createUser(
        'Bruno Admin',
        'bruno@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      await remove.execute(admin.id);

      expect(await users.findById(admin.id)).toBeNull();
    });

    it('não conta administradores bloqueados como o último ativo', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );
      await createUser(
        'Bruno Admin',
        'bruno@quimovia.com',
        UserRole.SYSTEM_ADMIN,
        UserStatus.BLOCKED,
      );

      await expect(remove.execute(admin.id)).rejects.toBeInstanceOf(
        BusinessRuleError,
      );
    });
  });
});
