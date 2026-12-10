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

const OPERATOR = {
  nome: 'Maria Silva',
  email: 'maria.silva@quimovia.com',
  login: 'maria.silva',
  senha: 'S3nhaForte!',
};

describe('OperatorsController (e2e)', () => {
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
  function createOperator(
    overrides: Partial<typeof OPERATOR> = {},
  ): request.Test {
    return request(app.getHttpServer())
      .post('/operadores')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...OPERATOR, ...overrides });
  }

  function authenticate(login: string, senha: string): request.Test {
    return request(app.getHttpServer())
      .post('/operadores/autenticacao')
      .send({ login, senha });
  }

  describe('POST /operadores', () => {
    it('cadastra o operador e não expõe o hash da senha', async () => {
      const response = await createOperator().expect(201);

      expect(response.body).toMatchObject({
        name: 'Maria Silva',
        email: 'maria.silva@quimovia.com',
        login: 'maria.silva',
        role: 'PORT_OPERATOR',
        status: 'ACTIVE',
      });
      expect(response.body.passwordHash).toBeUndefined();
      expect(response.body.senha).toBeUndefined();
    });

    it('recusa o cadastro feito por quem não é administrador', async () => {
      await createOperator().expect(201);
      const { body } = await authenticate(
        OPERATOR.login,
        OPERATOR.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .post('/operadores')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .send({ ...OPERATOR, login: 'outro.login', email: 'o@quimovia.com' })
        .expect(403);
    });

    it('recusa o cadastro sem token', async () => {
      await request(app.getHttpServer())
        .post('/operadores')
        .send(OPERATOR)
        .expect(401);
    });

    it('recusa um login já cadastrado', async () => {
      await createOperator().expect(201);

      await createOperator({ email: 'outra@quimovia.com' }).expect(409);
    });

    it('recusa um e-mail já cadastrado', async () => {
      await createOperator().expect(201);

      await createOperator({ login: 'outro.login' }).expect(409);
    });

    it('recusa um login com espaço', async () => {
      const response = await createOperator({ login: 'maria silva' }).expect(
        400,
      );

      expect(JSON.stringify(response.body.message)).toContain('login');
    });

    it('recusa uma senha curta', async () => {
      await createOperator({ senha: '1234' }).expect(400);
    });

    it('recusa campos fora do contrato', async () => {
      await request(app.getHttpServer())
        .post('/operadores')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...OPERATOR, role: 'SYSTEM_ADMIN' })
        .expect(400);
    });
  });

  describe('GET /operadores', () => {
    it('lista os operadores cadastrados', async () => {
      await createOperator().expect(201);
      await createOperator({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/operadores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(2);
      expect(response.body.pagina).toBe(1);
      expect(response.body.limite).toBe(20);
      expect(response.body.items).toHaveLength(2);
    });

    it('não lista o administrador, que não é operador', async () => {
      const response = await request(app.getHttpServer())
        .get('/operadores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(0);
    });

    it('filtra pelo trecho do login', async () => {
      await createOperator().expect(201);
      await createOperator({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/operadores')
        .query({ login: 'joao' })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(1);
      expect(response.body.items[0].login).toBe('joao.souza');
    });

    it('respeita pagina e limite', async () => {
      await createOperator().expect(201);
      await createOperator({
        login: 'joao.souza',
        email: 'joao.souza@quimovia.com',
      }).expect(201);

      const response = await request(app.getHttpServer())
        .get('/operadores')
        .query({ pagina: 2, limite: 1 })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.total).toBe(2);
      expect(response.body.items).toHaveLength(1);
      expect(response.body.pagina).toBe(2);
    });

    it('recusa uma paginação inválida', async () => {
      await request(app.getHttpServer())
        .get('/operadores')
        .query({ limite: 500 })
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });

    it('recusa a listagem sem token', async () => {
      await request(app.getHttpServer()).get('/operadores').expect(401);
    });
  });

  describe('PUT /operadores/:id', () => {
    it('atualiza o nome e mantém o login', async () => {
      const { body: created } = await createOperator().expect(201);

      const response = await request(app.getHttpServer())
        .put(`/operadores/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Maria Souza' })
        .expect(200);

      expect(response.body.name).toBe('Maria Souza');
      expect(response.body.login).toBe('maria.silva');
    });

    it('troca a senha, que passa a valer na autenticação', async () => {
      const { body: created } = await createOperator().expect(201);

      await request(app.getHttpServer())
        .put(`/operadores/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ senha: 'N0vaS3nhaForte!' })
        .expect(200);

      await authenticate(OPERATOR.login, OPERATOR.senha).expect(401);
      await authenticate(OPERATOR.login, 'N0vaS3nhaForte!').expect(200);
    });

    it('responde 404 para um usuário que não é operador', async () => {
      const { body: admins } = await request(app.getHttpServer())
        .get('/users')
        .expect(200);
      const adminId = admins.items[0].id;

      await request(app.getHttpServer())
        .put(`/operadores/${adminId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ nome: 'Outro Nome' })
        .expect(404);
    });

    it('recusa a alteração feita por quem não é administrador', async () => {
      const { body: created } = await createOperator().expect(201);
      const { body } = await authenticate(
        OPERATOR.login,
        OPERATOR.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .put(`/operadores/${created.id}`)
        .set('Authorization', `Bearer ${body.accessToken}`)
        .send({ nome: 'Maria Souza' })
        .expect(403);
    });
  });

  describe('DELETE /operadores/:id', () => {
    it('exclui o operador, que some da listagem e perde o acesso', async () => {
      const { body: created } = await createOperator().expect(201);

      await request(app.getHttpServer())
        .delete(`/operadores/${created.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);

      const response = await request(app.getHttpServer())
        .get('/operadores')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(response.body.total).toBe(0);

      await authenticate(OPERATOR.login, OPERATOR.senha).expect(401);
    });

    it('responde 404 para um id inexistente', async () => {
      await request(app.getHttpServer())
        .delete('/operadores/id-inexistente')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });

    it('recusa a exclusão feita por quem não é administrador', async () => {
      const { body: created } = await createOperator().expect(201);
      const { body } = await authenticate(
        OPERATOR.login,
        OPERATOR.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .delete(`/operadores/${created.id}`)
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(403);
    });
  });

  describe('POST /operadores/autenticacao', () => {
    it('devolve o token de acesso e o operador', async () => {
      await createOperator().expect(201);

      const response = await authenticate(
        OPERATOR.login,
        OPERATOR.senha,
      ).expect(200);

      expect(response.body.accessToken).toBeTruthy();
      expect(response.body.tokenType).toBe('Bearer');
      expect(response.body.expiresAt).toBeTruthy();
      expect(response.body.user).toMatchObject({
        login: 'maria.silva',
        role: 'PORT_OPERATOR',
      });
    });

    it('aceita o login digitado em maiúsculas', async () => {
      await createOperator().expect(201);

      await authenticate('MARIA.SILVA', OPERATOR.senha).expect(200);
    });

    it('devolve um token que vale nas rotas protegidas', async () => {
      await createOperator().expect(201);
      const { body } = await authenticate(
        OPERATOR.login,
        OPERATOR.senha,
      ).expect(200);

      await request(app.getHttpServer())
        .get('/operadores')
        .set('Authorization', `Bearer ${body.accessToken}`)
        .expect(200);
    });

    it('responde 401 com a senha errada', async () => {
      await createOperator().expect(201);

      const response = await authenticate(
        OPERATOR.login,
        'SenhaErrada!',
      ).expect(401);

      expect(response.body.message).toBe('Login ou senha inválidos.');
    });

    it('responde 401 para um login inexistente', async () => {
      await authenticate('ninguem', OPERATOR.senha).expect(401);
    });

    it('responde 401, e não 403, para quem tem outro perfil', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Carlos Pereira',
          email: 'carlos@transportadora.com',
          password: 'S3nhaForte!',
          role: 'SHIPPER_DRIVER',
        })
        .expect(201);

      await authenticate('carlos', 'S3nhaForte!').expect(401);
    });

    it('recusa o corpo sem login ou senha', async () => {
      await request(app.getHttpServer())
        .post('/operadores/autenticacao')
        .send({ login: '' })
        .expect(400);
    });
  });
});
