import { jest } from '@jest/globals';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { UserModule } from '@/modules/user/user.module.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
import { loginAsAdmin } from '../mocks/admin-session.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { PasswordHasherMock } from '../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../mocks/session-repository.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';
import { UserRepositoryMock } from '../mocks/user-repository.mock.js';

const DISPATCHER = {
  nome: 'Maria Silva',
  email: 'maria.silva@quimovia.com',
  login: 'maria.silva',
  senha: 'S3nhaForte!',
};

describe('DispatchersController (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;

  beforeEach(async () => {
    // Os casos de uso registram os erros esperados (401, 404, 409) no log.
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

    adminToken = await loginAsAdmin(app, app.get(USER_REPOSITORY));
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  // Devolvem o Test do supertest, e não uma Promise, para que o .expect()
  // encadeado continue disponível em quem chama.
  function createDispatcher(
    overrides: Partial<typeof DISPATCHER> = {},
  ): request.Test {
    return request(app.getHttpServer())
      .post('/despachantes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...DISPATCHER, ...overrides });
  }

  function authenticate(login: string, senha: string): request.Test {
    return request(app.getHttpServer())
      .post('/despachantes/autenticacao')
      .send({ login, senha });
  }

  describe('POST /despachantes', () => {
    it('cadastra o despachante e não expõe o hash da senha', async () => {
      const response = await createDispatcher().expect(201);

      expect(response.body).toMatchObject({
        name: 'Maria Silva',
        email: 'maria.silva@quimovia.com',
        login: 'maria.silva',
        role: 'SHIPPER_DRIVER',
        status: 'ACTIVE',
      });
      expect(response.body.passwordHash).toBeUndefined();
      expect(response.body.senha).toBeUndefined();
    });

    it('recusa o cadastro feito por um despachante autenticado', async () => {
      await createDispatcher().expect(201);
      const { body } = await authenticate(
        DISPATCHER.login,
        DISPATCHER.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .post('/despachantes')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .send({ ...DISPATCHER, login: 'outro.login', email: 'o@quimovia.com' })
        .expect(403);
    });

    it('aceita o cadastro feito por um operador', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Ana Operadora',
          email: 'ana.operadora@quimovia.com',
          password: 'S3nhaForte!',
          role: 'PORT_OPERATOR',
        })
        .expect(201);

      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'ana.operadora@quimovia.com',
          password: 'S3nhaForte!',
        })
        .expect(200);

      await request(app.getHttpServer())
        .post('/despachantes')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .send(DISPATCHER)
        .expect(201);
    });

    it('recusa o cadastro sem token', async () => {
      await request(app.getHttpServer())
        .post('/despachantes')
        .send(DISPATCHER)
        .expect(401);
    });

    it('recusa um login já cadastrado', async () => {
      await createDispatcher().expect(201);

      await createDispatcher({ email: 'outra@quimovia.com' }).expect(409);
    });

    it('recusa um e-mail já cadastrado', async () => {
      await createDispatcher().expect(201);

      await createDispatcher({ login: 'outro.login' }).expect(409);
    });

    it('recusa um login com espaço', async () => {
      const response = await createDispatcher({ login: 'maria silva' }).expect(
        400,
      );

      expect(JSON.stringify(response.body.message)).toContain('login');
    });

    it('recusa uma senha curta', async () => {
      await createDispatcher({ senha: '1234' }).expect(400);
    });

    it('recusa campos fora do contrato', async () => {
      await request(app.getHttpServer())
        .post('/despachantes')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...DISPATCHER, role: 'SYSTEM_ADMIN' })
        .expect(400);
    });
  });

  describe('GET /despachantes', () => {
    it('lista os despachantes cadastrados', async () => {
      await createDispatcher().expect(201);
      await createDispatcher({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/despachantes')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(2);
      expect(response.body.pagina).toBe(1);
      expect(response.body.limite).toBe(20);
      expect(response.body.items).toHaveLength(2);
    });

    it('não lista o administrador, que não é despachante', async () => {
      const response = await request(app.getHttpServer())
        .get('/despachantes')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(0);
    });

    it('filtra pelo trecho do login', async () => {
      await createDispatcher().expect(201);
      await createDispatcher({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/despachantes')
        .query({ login: 'joao' })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(1);
      expect(response.body.items[0].login).toBe('joao.souza');
    });

    it('respeita pagina e limite', async () => {
      await createDispatcher().expect(201);
      await createDispatcher({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/despachantes')
        .query({ pagina: 2, limite: 1 })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(2);
      expect(response.body.items).toHaveLength(1);
      expect(response.body.pagina).toBe(2);
    });

    it('recusa uma paginação inválida', async () => {
      await request(app.getHttpServer())
        .get('/despachantes')
        .query({ limite: 500 })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });

    it('recusa a listagem sem token', async () => {
      await request(app.getHttpServer()).get('/despachantes').expect(401);
    });
  });

  describe('PUT /despachantes/:id', () => {
    it('atualiza o nome e mantém o login', async () => {
      const { body: created } = await createDispatcher().expect(201);

      const response = await request(app.getHttpServer())
        .put(`/despachantes/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Maria Souza' })
        .expect(200);

      expect(response.body.name).toBe('Maria Souza');
      expect(response.body.login).toBe('maria.silva');
    });

    it('troca a senha, que passa a valer na autenticação', async () => {
      const { body: created } = await createDispatcher().expect(201);

      await request(app.getHttpServer())
        .put(`/despachantes/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ senha: 'N0vaS3nhaForte!' })
        .expect(200);

      await authenticate(DISPATCHER.login, DISPATCHER.senha).expect(401);
      await authenticate(DISPATCHER.login, 'N0vaS3nhaForte!').expect(200);
    });

    it('responde 404 para um usuário que não é despachante', async () => {
      const { body: admins } = await request(app.getHttpServer())
        .get('/users')
        .expect(200);
      const adminId = admins.items[0].id;

      await request(app.getHttpServer())
        .put(`/despachantes/${adminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Outro Nome' })
        .expect(404);
    });

    it('recusa a alteração feita por um despachante autenticado', async () => {
      const { body: created } = await createDispatcher().expect(201);
      const { body } = await authenticate(
        DISPATCHER.login,
        DISPATCHER.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .put(`/despachantes/${created.id}`)
        .set('Authorization', `Bearer ${body.accessToken}`)
        .send({ nome: 'Maria Souza' })
        .expect(403);
    });
  });

  describe('DELETE /despachantes/:id', () => {
    it('exclui o despachante, que some da listagem e perde o acesso', async () => {
      const { body: created } = await createDispatcher().expect(201);

      await request(app.getHttpServer())
        .delete(`/despachantes/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);

      const response = await request(app.getHttpServer())
        .get('/despachantes')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(response.body.total).toBe(0);

      await authenticate(DISPATCHER.login, DISPATCHER.senha).expect(401);
    });

    it('responde 404 para um id inexistente', async () => {
      await request(app.getHttpServer())
        .delete('/despachantes/id-inexistente')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });

    it('recusa a exclusão feita por um despachante autenticado', async () => {
      const { body: created } = await createDispatcher().expect(201);
      const { body } = await authenticate(
        DISPATCHER.login,
        DISPATCHER.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .delete(`/despachantes/${created.id}`)
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(403);
    });
  });

  describe('POST /despachantes/autenticacao', () => {
    it('devolve o token de acesso e o despachante', async () => {
      await createDispatcher().expect(201);

      const response = await authenticate(
        DISPATCHER.login,
        DISPATCHER.senha,
      ).expect(200);

      expect(response.body.accessToken).toBeTruthy();
      expect(response.body.tokenType).toBe('Bearer');
      expect(response.body.expiresAt).toBeTruthy();
      expect(response.body.user).toMatchObject({
        login: 'maria.silva',
        role: 'SHIPPER_DRIVER',
      });
    });

    it('aceita o login digitado em maiúsculas', async () => {
      await createDispatcher().expect(201);

      await authenticate('MARIA.SILVA', DISPATCHER.senha).expect(200);
    });

    it('devolve um token que vale nas rotas protegidas', async () => {
      await createDispatcher().expect(201);
      const { body } = await authenticate(
        DISPATCHER.login,
        DISPATCHER.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .get('/despachantes')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
    });

    it('responde 401 com a senha errada', async () => {
      await createDispatcher().expect(201);

      const response = await authenticate(
        DISPATCHER.login,
        'SenhaErrada!',
      ).expect(401);

      expect(response.body.message).toBe('Login ou senha inválidos.');
    });

    it('responde 401 para um login inexistente', async () => {
      await authenticate('ninguem', DISPATCHER.senha).expect(401);
    });

    it('responde 401, e não 403, para quem tem outro perfil', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Carlos Pereira',
          email: 'carlos@quimovia.com',
          login: 'carlos',
          password: 'S3nhaForte!',
          role: 'PORT_OPERATOR',
        })
        .expect(201);

      await authenticate('carlos', 'S3nhaForte!').expect(401);
    });

    it('recusa o corpo sem login ou senha', async () => {
      await request(app.getHttpServer())
        .post('/despachantes/autenticacao')
        .send({ login: '' })
        .expect(400);
    });
  });
});
