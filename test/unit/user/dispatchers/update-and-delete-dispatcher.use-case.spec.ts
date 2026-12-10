import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { DeleteDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/delete-dispatcher.use-case.js';
import { UpdateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/update-dispatcher.use-case.js';
import { DeleteUserUseCase } from '@/modules/user/application/use-cases/users/delete-user.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import {
  ConflictError,
  ResourceNotFoundError,
} from '@/shared/domain/errors/domain.error.js';
import { PasswordHasherMock } from '../../../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../../../mocks/session-repository.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('Despachantes: atualização e exclusão', () => {
  let users: UserRepositoryMock;
  let sessions: SessionRepositoryMock;
  let updateUseCase: UpdateDispatcherUseCase;
  let deleteUseCase: DeleteDispatcherUseCase;

  async function registerDispatcher(
    role: UserRole = UserRole.SHIPPER_DRIVER,
  ): Promise<User> {
    return users.create(
      User.create({
        name: 'Maria Silva',
        email: 'maria.silva@quimovia.com',
        login: 'maria.silva',
        passwordHash: 'hash:S3nhaForte!',
        role,
      }),
    );
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    users = new UserRepositoryMock();
    sessions = new SessionRepositoryMock();
    updateUseCase = new UpdateDispatcherUseCase(users, new PasswordHasherMock());
    deleteUseCase = new DeleteDispatcherUseCase(
      users,
      new DeleteUserUseCase(users, sessions),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('UpdateDispatcherUseCase', () => {
    it('atualiza apenas os campos enviados', async () => {
      const dispatcher = await registerDispatcher();

      const updated = await updateUseCase.execute(dispatcher.id, {
        name: 'Maria Souza',
      });

      expect(updated.name).toBe('Maria Souza');
      expect(updated.email).toBe('maria.silva@quimovia.com');
      expect(updated.passwordHash).toBe('hash:S3nhaForte!');
    });

    it('grava a nova senha em hash', async () => {
      const dispatcher = await registerDispatcher();

      const updated = await updateUseCase.execute(dispatcher.id, {
        password: 'N0vaS3nhaForte!',
      });

      expect(updated.passwordHash).toBe('hash:N0vaS3nhaForte!');
    });

    it('não altera o login do despachante', async () => {
      const dispatcher = await registerDispatcher();

      const updated = await updateUseCase.execute(dispatcher.id, {
        name: 'Maria Souza',
      });

      expect(updated.login).toBe('maria.silva');
    });

    it('rejeita um e-mail que já pertence a outro usuário', async () => {
      const dispatcher = await registerDispatcher();
      await users.create(
        User.create({
          name: 'João Souza',
          email: 'joao.souza@quimovia.com',
          login: 'joao.souza',
          passwordHash: 'hash:S3nhaForte!',
          role: UserRole.SHIPPER_DRIVER,
        }),
      );

      await expect(
        updateUseCase.execute(dispatcher.id, {
          email: 'joao.souza@quimovia.com',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('aceita o próprio e-mail do despachante', async () => {
      const dispatcher = await registerDispatcher();

      const updated = await updateUseCase.execute(dispatcher.id, {
        email: 'maria.silva@quimovia.com',
      });

      expect(updated.email).toBe('maria.silva@quimovia.com');
    });

    it('responde 404 para um usuário que não é despachante', async () => {
      const admin = await users.create(
        User.create({
          name: 'Administrador do Sistema',
          email: 'admin@quimovia.com',
          passwordHash: 'hash:admin',
          role: UserRole.SYSTEM_ADMIN,
        }),
      );

      await expect(
        updateUseCase.execute(admin.id, { name: 'Outro Nome' }),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });

    it('responde 404 para um id inexistente', async () => {
      await expect(
        updateUseCase.execute('id-inexistente', { name: 'Outro Nome' }),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });
  });

  describe('DeleteDispatcherUseCase', () => {
    it('exclui logicamente o despachante', async () => {
      const dispatcher = await registerDispatcher();

      await deleteUseCase.execute(dispatcher.id);

      expect(await users.findById(dispatcher.id)).toBeNull();
    });

    it('responde 404 para um operador, que não é despachante', async () => {
      const operator = await users.create(
        User.create({
          name: 'Carlos Pereira',
          email: 'carlos@quimovia.com',
          passwordHash: 'hash:S3nhaForte!',
          role: UserRole.PORT_OPERATOR,
        }),
      );

      await expect(deleteUseCase.execute(operator.id)).rejects.toBeInstanceOf(
        ResourceNotFoundError,
      );
      expect(await users.findById(operator.id)).not.toBeNull();
    });

    it('responde 404 para um id inexistente', async () => {
      await expect(
        deleteUseCase.execute('id-inexistente'),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });
  });
});
