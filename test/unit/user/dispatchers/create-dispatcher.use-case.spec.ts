import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { CreateDispatcherUseCase } from '@/modules/user/application/use-cases/dispatchers/create-dispatcher.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import {
  BusinessRuleError,
  ConflictError,
} from '@/shared/domain/errors/domain.error.js';
import { PasswordHasherMock } from '../../../mocks/password-hasher.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('CreateDispatcherUseCase', () => {
  let users: UserRepositoryMock;
  let useCase: CreateDispatcherUseCase;

  const input = {
    name: 'Maria Silva',
    email: 'maria.silva@quimovia.com',
    login: 'maria.silva',
    password: 'S3nhaForte!',
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    users = new UserRepositoryMock();
    useCase = new CreateDispatcherUseCase(users, new PasswordHasherMock());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('cadastra o despachante com o perfil canônico e a senha em hash', async () => {
    const dispatcher = await useCase.execute(input);

    expect(dispatcher.role).toBe(UserRole.SHIPPER_DRIVER);
    expect(dispatcher.status).toBe(UserStatus.ACTIVE);
    expect(dispatcher.login).toBe('maria.silva');
    expect(dispatcher.passwordHash).toBe('hash:S3nhaForte!');
    expect(await users.findById(dispatcher.id)).not.toBeNull();
  });

  it('normaliza o login e o e-mail para letras minúsculas', async () => {
    const dispatcher = await useCase.execute({
      ...input,
      login: 'Maria.Silva',
      email: 'Maria.Silva@Quimovia.com',
    });

    expect(dispatcher.login).toBe('maria.silva');
    expect(dispatcher.email).toBe('maria.silva@quimovia.com');
  });

  it('rejeita um login já cadastrado', async () => {
    await useCase.execute(input);

    await expect(
      useCase.execute({ ...input, email: 'outra@quimovia.com' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejeita um login já cadastrado em letras maiúsculas', async () => {
    await useCase.execute(input);

    await expect(
      useCase.execute({
        ...input,
        email: 'outra@quimovia.com',
        login: 'MARIA.SILVA',
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejeita um e-mail já cadastrado', async () => {
    await useCase.execute(input);

    await expect(
      useCase.execute({ ...input, login: 'outro.login' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejeita o login de um usuário excluído, que continua reservado', async () => {
    const dispatcher = await useCase.execute(input);
    dispatcher.delete();
    await users.update(dispatcher);

    await expect(
      useCase.execute({ ...input, email: 'outra@quimovia.com' }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejeita um login com caracteres inválidos', async () => {
    await expect(
      useCase.execute({ ...input, login: 'maria silva' }),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it('não encontra o despachante recém-criado pelo login de outra pessoa', async () => {
    await useCase.execute(input);

    expect(await users.findByLogin('joao.souza')).toBeNull();
    expect(await users.findByLogin('maria.silva')).not.toBeNull();
  });

  it('registra o cadastro na auditoria com o nome do administrador', async () => {
    const admin = await users.create(
      User.create({
        name: 'Administrador do Sistema',
        email: 'admin@quimovia.com',
        passwordHash: 'hash:admin',
        role: UserRole.SYSTEM_ADMIN,
      }),
    );
    const record = jest.fn(async () => undefined);
    const useCaseWithAudit = new CreateDispatcherUseCase(
      users,
      new PasswordHasherMock(),
      { record } as never,
    );

    await useCaseWithAudit.execute(input, { id: admin.id });

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: admin.id,
        actorName: 'Administrador do Sistema',
      }),
    );
  });
});
