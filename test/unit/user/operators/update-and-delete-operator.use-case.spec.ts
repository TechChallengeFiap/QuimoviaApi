import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { DeleteOperatorUseCase } from '@/modules/user/application/use-cases/operators/delete-operator.use-case.js';
import { UpdateOperatorUseCase } from '@/modules/user/application/use-cases/operators/update-operator.use-case.js';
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

describe('Operadores: atualização e exclusão', () => {
  let users: UserRepositoryMock;
  let sessions: SessionRepositoryMock;
  let updateUseCase: UpdateOperatorUseCase;
  let deleteUseCase: DeleteOperatorUseCase;

  async function registerOperator(
    role: UserRole = UserRole.PORT_OPERATOR,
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
    updateUseCase = new UpdateOperatorUseCase(users, new PasswordHasherMock());
    deleteUseCase = new DeleteOperatorUseCase(
      users,
      new DeleteUserUseCase(users, sessions),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('UpdateOperatorUseCase', () => {
    it('atualiza apenas os campos enviados', async () => {
      const operator = await registerOperator();

      const updated = await updateUseCase.execute(operator.id, {
        name: 'Maria Souza',
      });

      expect(updated.name).toBe('Maria Souza');
      expect(updated.email).toBe('maria.silva@quimovia.com');
      expect(updated.passwordHash).toBe('hash:S3nhaForte!');
    });

    it('grava a nova senha em hash', async () => {
      const operator = await registerOperator();

      const updated = await updateUseCase.execute(operator.id, {
        password: 'N0vaS3nhaForte!',
      });

      expect(updated.passwordHash).toBe('hash:N0vaS3nhaForte!');
    });

    it('não altera o login do operador', async () => {
      const operator = await registerOperator();

      const updated = await updateUseCase.execute(operator.id, {
        name: 'Maria Souza',
      });

      expect(updated.login).toBe('maria.silva');
    });

    it('rejeita um e-mail que já pertence a outro usuário', async () => {
      const operator = await registerOperator();
      await users.create(
        User.create({
          name: 'João Souza',
          email: 'joao.souza@quimovia.com',
          login: 'joao.souza',
          passwordHash: 'hash:S3nhaForte!',
          role: UserRole.PORT_OPERATOR,
        }),
      );

      await expect(
        updateUseCase.execute(operator.id, {
          email: 'joao.souza@quimovia.com',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('aceita o próprio e-mail do operador', async () => {
      const operator = await registerOperator();

      const updated = await updateUseCase.execute(operator.id, {
        email: 'maria.silva@quimovia.com',
      });

      expect(updated.email).toBe('maria.silva@quimovia.com');
    });

    it('responde 404 para um usuário que não é operador', async () => {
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

  describe('DeleteOperatorUseCase', () => {
    it('exclui logicamente o operador', async () => {
      const operator = await registerOperator();

      await deleteUseCase.execute(operator.id);

      expect(await users.findById(operator.id)).toBeNull();
    });

    it('aceita os perfis de operador herdados da Fase 2', async () => {
      const operator = await registerOperator(UserRole.OPERATIONS_MANAGER);

      await deleteUseCase.execute(operator.id);

      expect(await users.findById(operator.id)).toBeNull();
    });

    it('responde 404 para um usuário que não é operador', async () => {
      const shipper = await users.create(
        User.create({
          name: 'Carlos Pereira',
          email: 'carlos@transportadora.com',
          passwordHash: 'hash:S3nhaForte!',
          role: UserRole.SHIPPER_DRIVER,
        }),
      );

      await expect(
        deleteUseCase.execute(shipper.id),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
      expect(await users.findById(shipper.id)).not.toBeNull();
    });

    it('responde 404 para um id inexistente', async () => {
      await expect(
        deleteUseCase.execute('id-inexistente'),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });
  });
});
