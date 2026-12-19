import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ListDispatchersUseCase } from '@/modules/user/application/use-cases/dispatchers/list-dispatchers.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { UserRepositoryMock } from '../../../mocks/user-repository.mock.js';

describe('ListDispatchersUseCase', () => {
  let users: UserRepositoryMock;
  let useCase: ListDispatchersUseCase;

  async function register(
    login: string,
    role: UserRole = UserRole.SHIPPER_DRIVER,
  ): Promise<User> {
    return users.create(
      User.create({
        name: `Usuário ${login}`,
        email: `${login}@quimovia.com`,
        login,
        passwordHash: 'hash:S3nhaForte!',
        role,
      }),
    );
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    users = new UserRepositoryMock();
    useCase = new ListDispatchersUseCase(users);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lista apenas os despachantes, deixando os outros perfis de fora', async () => {
    await register('maria.silva');
    await register('carlos.pereira', UserRole.SHIPPER_DRIVER);
    await register('joao.souza', UserRole.TECHNICAL_MANAGER);
    await register('ana.lima', UserRole.OPERATIONS_MANAGER);
    await register('admin.sistema', UserRole.SYSTEM_ADMIN);

    const page = await useCase.execute();

    expect(page.total).toBe(2);
    const logins = page.items
      .map((user) => user.login ?? '')
      .sort((a, b) => a.localeCompare(b));

    expect(logins).toEqual(['carlos.pereira', 'maria.silva']);
  });

  it('filtra pelo trecho do login, sem diferenciar maiúsculas', async () => {
    await register('maria.silva');
    await register('joao.souza');

    const page = await useCase.execute({ login: 'MARIA' });

    expect(page.total).toBe(1);
    expect(page.items[0]?.login).toBe('maria.silva');
  });

  it('usa a página 1 e 20 itens por página quando nada é informado', async () => {
    const page = await useCase.execute();

    expect(page.page).toBe(1);
    expect(page.pageSize).toBe(20);
  });

  it('respeita a paginação informada', async () => {
    await register('despachante.um');
    await register('despachante.dois');
    await register('despachante.tres');

    const page = await useCase.execute({ page: 2, pageSize: 2 });

    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(1);
    expect(page.page).toBe(2);
    expect(page.pageSize).toBe(2);
  });

  it('não lista um despachante excluído', async () => {
    const dispatcher = await register('maria.silva');
    dispatcher.delete();
    await users.update(dispatcher);

    const page = await useCase.execute();

    expect(page.total).toBe(0);
  });
});
