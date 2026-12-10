import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { AuthenticateByLoginUseCase } from '@/modules/user/application/use-cases/auth/authenticate-by-login.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import {
  OPERATOR_ROLES,
  UserRole,
} from '@/modules/user/domain/enums/user-role.enum.js';
import { UserStatus } from '@/modules/user/domain/enums/user-status.enum.js';
import {
  AccessDeniedError,
  AuthenticationError,
} from '@/shared/domain/errors/domain.error.js';
import { AccessTokenServiceMock } from '../../../mocks/access-token-service.mock.js';
import { PasswordHasherMock } from '../../../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../../../mocks/session-repository.mock.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('AuthenticateByLoginUseCase', () => {
  let users: UserRepositoryMock;
  let sessions: SessionRepositoryMock;
  let useCase: AuthenticateByLoginUseCase;

  const PASSWORD = 'S3nhaForte!';

  async function registerOperator(
    overrides: {
      login?: string;
      role?: UserRole;
      status?: UserStatus;
    } = {},
  ): Promise<User> {
    return users.create(
      User.create({
        name: 'Maria Silva',
        email: 'maria.silva@quimovia.com',
        login: overrides.login ?? 'maria.silva',
        passwordHash: `hash:${PASSWORD}`,
        role: overrides.role ?? UserRole.PORT_OPERATOR,
        status: overrides.status,
      }),
    );
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    users = new UserRepositoryMock();
    sessions = new SessionRepositoryMock();
    useCase = new AuthenticateByLoginUseCase(
      users,
      sessions,
      new PasswordHasherMock(),
      new AccessTokenServiceMock(),
      { durationInSeconds: 3600 },
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('autentica o operador e devolve o token de acesso', async () => {
    const operator = await registerOperator();

    const result = await useCase.execute({
      login: 'maria.silva',
      password: PASSWORD,
      allowedRoles: OPERATOR_ROLES,
    });

    expect(result.accessToken).toBeTruthy();
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(result.user.id).toBe(operator.id);
  });

  it('aceita o login digitado em maiúsculas', async () => {
    await registerOperator();

    const result = await useCase.execute({
      login: 'MARIA.SILVA',
      password: PASSWORD,
      allowedRoles: OPERATOR_ROLES,
    });

    expect(result.accessToken).toBeTruthy();
  });

  it('registra o horário do login', async () => {
    await registerOperator();

    const result = await useCase.execute({
      login: 'maria.silva',
      password: PASSWORD,
      allowedRoles: OPERATOR_ROLES,
    });

    expect(result.user.lastLoginAt).not.toBeNull();
  });

  it('recusa a senha errada', async () => {
    await registerOperator();

    await expect(
      useCase.execute({
        login: 'maria.silva',
        password: 'OutraSenha!',
        allowedRoles: OPERATOR_ROLES,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('recusa um login inexistente', async () => {
    await expect(
      useCase.execute({
        login: 'ninguem',
        password: PASSWORD,
        allowedRoles: OPERATOR_ROLES,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('recusa, como credencial inválida, quem tem outro perfil', async () => {
    await registerOperator({ role: UserRole.SHIPPER_DRIVER });

    await expect(
      useCase.execute({
        login: 'maria.silva',
        password: PASSWORD,
        allowedRoles: OPERATOR_ROLES,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('aceita os perfis de operador herdados da Fase 2', async () => {
    await registerOperator({ role: UserRole.TECHNICAL_MANAGER });

    const result = await useCase.execute({
      login: 'maria.silva',
      password: PASSWORD,
      allowedRoles: OPERATOR_ROLES,
    });

    expect(result.accessToken).toBeTruthy();
  });

  it('recusa uma conta bloqueada', async () => {
    await registerOperator({ status: UserStatus.BLOCKED });

    await expect(
      useCase.execute({
        login: 'maria.silva',
        password: PASSWORD,
        allowedRoles: OPERATOR_ROLES,
      }),
    ).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it('não autentica um operador excluído', async () => {
    const operator = await registerOperator();
    operator.delete();
    await users.update(operator);

    await expect(
      useCase.execute({
        login: 'maria.silva',
        password: PASSWORD,
        allowedRoles: OPERATOR_ROLES,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });
});
