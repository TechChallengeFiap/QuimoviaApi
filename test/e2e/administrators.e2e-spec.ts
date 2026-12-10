import { jest } from '@jest/globals';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { LAST_ADMINISTRATOR_MESSAGE } from '@/modules/user/application/use-cases/administrators/delete-administrator.use-case.js';
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import type { UserRepository } from '@/modules/user/domain/repositories/user.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { UserModule } from '@/modules/user/user.module.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
import { loginAsAdmin } from '../mocks/admin-session.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { PasswordHasherMock } from '../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../mocks/session-repository.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';
import { UserRepositoryMock } from '../mocks/user-repository.mock.js';

const SENHA = 'S3nhaForte!';

describe('AdministratorsController (e2e)', () => {
  let app: INestApplication;
  let users: UserRepository;
  let adminToken: string;

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [UserModule],
    })
      .overrideProvider(USER_REPOSITORY)
      .useClass(UserRepositoryMock)
      .overrideProvider(PASSWORD_HASHER)
      .useClass(PasswordHasherMock)
      .overrideProvider(SESSION_REPOSITORY)
      .useClass(SessionRepositoryMock)
      .overrideProvider(AUTH_CONFIG)
      .useValue(TEST_AUTH_CONFIG)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new DomainExceptionFilter(app.get(HttpAdapterHost)));
    await startTestApp(app);

    users = app.get(USER_REPOSITORY);
    adminToken = await loginAsAdmin(app, users);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  async function createUser(
    name: string,
    email: string,
    role: UserRole,
  ): Promise<User> {
    return users.create(
      User.create({ name, email, passwordHash: `hash:${SENHA}`, role }),
    );
  }

  async function tokenOf(email: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: SENHA })
      .expect(200);

    return response.body.accessToken as string;
  }

  describe('autorização', () => {
    it('exige autenticação nas três rotas', async () => {
      const server = app.getHttpServer();

      await request(server).get('/administradores').expect(401);
      await request(server)
        .put('/administradores/qualquer-id')
        .send({ nome: 'Ana Souza' })
        .expect(401);
      await request(server).delete('/administradores/qualquer-id').expect(401);
    });

    it('recusa um operador autenticado com 403', async () => {
      await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );
      const operatorToken = await tokenOf('maria@quimovia.com');
      const server = app.getHttpServer();

      await request(server)
        .get('/administradores')
        .set('Authorization', `Bearer ${operatorToken}`)
        .expect(403);
      await request(server)
        .delete('/administradores/qualquer-id')
        .set('Authorization', `Bearer ${operatorToken}`)
        .expect(403);
    });
  });

  describe('GET /administradores', () => {
    it('lista apenas administradores, com os dados da paginação', async () => {
      await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      const response = await request(app.getHttpServer())
        .get('/administradores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body).toMatchObject({ total: 1, pagina: 1, limite: 20 });
      expect(response.body.items).toHaveLength(1);
      expect(response.body.items[0]).toMatchObject({
        email: 'admin@quimovia.com',
        role: UserRole.SYSTEM_ADMIN,
      });
      expect(JSON.stringify(response.body)).not.toContain('hash:');
    });

    it('recusa uma página inválida com 400', async () => {
      await request(app.getHttpServer())
        .get('/administradores?pagina=0')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });
  });

  describe('PUT /administradores/:id', () => {
    it('atualiza o administrador', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      const response = await request(app.getHttpServer())
        .put(`/administradores/${admin.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Ana Souza' })
        .expect(200);

      expect(response.body).toMatchObject({
        id: admin.id,
        name: 'Ana Souza',
      });
    });

    it('responde 404 para um usuário que não é administrador', async () => {
      const operator = await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      await request(app.getHttpServer())
        .put(`/administradores/${operator.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Maria Souza' })
        .expect(404);
    });

    it('responde 409 quando o e-mail já é de outro usuário', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      await request(app.getHttpServer())
        .put(`/administradores/${admin.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ email: 'admin@quimovia.com' })
        .expect(409);
    });
  });

  describe('DELETE /administradores/:id', () => {
    it('exclui o administrador quando ainda resta outro ativo', async () => {
      const admin = await createUser(
        'Ana Admin',
        'ana@quimovia.com',
        UserRole.SYSTEM_ADMIN,
      );

      await request(app.getHttpServer())
        .delete(`/administradores/${admin.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);

      const list = await request(app.getHttpServer())
        .get('/administradores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(list.body.total).toBe(1);
    });

    it('recusa a exclusão do último administrador ativo com 422', async () => {
      const list = await request(app.getHttpServer())
        .get('/administradores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const onlyAdminId = list.body.items[0].id as string;

      const response = await request(app.getHttpServer())
        .delete(`/administradores/${onlyAdminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(422);

      expect(response.body.message).toBe(LAST_ADMINISTRATOR_MESSAGE);
    });

    it('responde 404 para um usuário que não é administrador', async () => {
      const operator = await createUser(
        'Maria Operadora',
        'maria@quimovia.com',
        UserRole.PORT_OPERATOR,
      );

      await request(app.getHttpServer())
        .delete(`/administradores/${operator.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });
});
