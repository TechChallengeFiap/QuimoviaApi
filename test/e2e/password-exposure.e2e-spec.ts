import { jest } from '@jest/globals';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { UserModule } from '@/modules/user/user.module.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
import { ADMIN_PASSWORD, loginAsAdmin } from '../mocks/admin-session.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { PasswordHasherMock } from '../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../mocks/session-repository.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';
import { UserRepositoryMock } from '../mocks/user-repository.mock.js';

const SENHA = 'S3nhaForte!';

/**
 * O PasswordHasherMock gera `hash:<senha>`, então procurar o prefixo e a senha
 * em claro cobre tanto o hash vazado quanto a senha devolvida sem querer.
 */
function expectNoSecret(body: unknown): void {
  const payload = JSON.stringify(body ?? {});

  expect(payload).not.toContain('passwordHash');
  expect(payload).not.toContain('hash:');
  expect(payload).not.toContain(SENHA);
  expect(payload).not.toContain(ADMIN_PASSWORD);
}

describe('hash da senha nas respostas (e2e)', () => {
  let app: INestApplication;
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

    adminToken = await loginAsAdmin(app, app.get(USER_REPOSITORY));
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  function asAdmin(test: request.Test): request.Test {
    return test.set('Authorization', `Bearer ${adminToken}`);
  }

  it('nenhuma rota de usuários devolve o hash ou a senha', async () => {
    const server = app.getHttpServer();

    const login = await request(server)
      .post('/auth/login')
      .send({ email: 'admin@quimovia.com', password: ADMIN_PASSWORD })
      .expect(200);
    expectNoSecret(login.body);

    const created = await asAdmin(request(server).post('/users')).send({
      name: 'Maria Silva',
      email: 'maria.silva@quimovia.com',
      password: SENHA,
      role: UserRole.PORT_OPERATOR,
    });
    expect(created.status).toBe(201);
    expectNoSecret(created.body);

    const id = created.body.id as string;

    expectNoSecret((await asAdmin(request(server).get('/users'))).body);
    expectNoSecret((await asAdmin(request(server).get(`/users/${id}`))).body);
    expectNoSecret(
      (await asAdmin(request(server).patch(`/users/${id}`)).send({
        password: SENHA,
      })).body,
    );

    const shipper = await request(server).post('/users/shippers').send({
      name: 'João Despachante',
      email: 'joao.despachante@quimovia.com',
      password: SENHA,
    });
    expectNoSecret(shipper.body);
  });

  it('nenhuma rota de operadores devolve o hash ou a senha', async () => {
    const server = app.getHttpServer();
    const operador = {
      nome: 'Ana Operadora',
      email: 'ana.operadora@quimovia.com',
      login: 'ana.operadora',
      senha: SENHA,
    };

    const created = await asAdmin(request(server).post('/operadores')).send(
      operador,
    );
    expect(created.status).toBe(201);
    expectNoSecret(created.body);

    const id = created.body.id as string;

    expectNoSecret((await asAdmin(request(server).get('/operadores'))).body);
    expectNoSecret(
      (await asAdmin(request(server).put(`/operadores/${id}`)).send({
        nome: 'Ana Maria Operadora',
      })).body,
    );

    const autenticacao = await request(server)
      .post('/operadores/autenticacao')
      .send({ login: operador.login, senha: operador.senha })
      .expect(200);
    expectNoSecret(autenticacao.body);
  });

  it('cadastra o usuário com o login enviado e o devolve na resposta', async () => {
    const created = await asAdmin(
      request(app.getHttpServer()).post('/users'),
    ).send({
      name: 'Bruno Gestor',
      email: 'bruno.gestor@quimovia.com',
      login: 'Bruno.Gestor',
      password: SENHA,
      role: UserRole.PORT_OPERATOR,
    });

    expect(created.status).toBe(201);
    expect(created.body).toHaveProperty('login', 'bruno.gestor');
    expectNoSecret(created.body);
  });

  it('recusa um login já usado por outro usuário com 409', async () => {
    const server = app.getHttpServer();
    const corpo = {
      name: 'Bruno Gestor',
      email: 'bruno.gestor@quimovia.com',
      login: 'bruno.gestor',
      password: SENHA,
      role: UserRole.PORT_OPERATOR,
    };

    await asAdmin(request(server).post('/users')).send(corpo).expect(201);
    await asAdmin(request(server).post('/users'))
      .send({ ...corpo, email: 'outro.gestor@quimovia.com' })
      .expect(409);
  });

  it('recusa um login com formato inválido com 400', async () => {
    await asAdmin(request(app.getHttpServer()).post('/users'))
      .send({
        name: 'Bruno Gestor',
        email: 'bruno.gestor@quimovia.com',
        login: 'bruno gestor',
        password: SENHA,
        role: UserRole.PORT_OPERATOR,
      })
      .expect(400);
  });

  it('nenhuma rota de despachantes devolve o hash ou a senha', async () => {
    const server = app.getHttpServer();
    const despachante = {
      nome: 'João Despachante',
      email: 'joao.despachante@quimovia.com',
      login: 'joao.despachante',
      senha: SENHA,
    };

    const created = await asAdmin(request(server).post('/despachantes')).send(
      despachante,
    );
    expect(created.status).toBe(201);
    expectNoSecret(created.body);

    const id = created.body.id as string;

    expectNoSecret((await asAdmin(request(server).get('/despachantes'))).body);
    expectNoSecret(
      (await asAdmin(request(server).put(`/despachantes/${id}`)).send({
        nome: 'João Pedro Despachante',
      })).body,
    );

    const autenticacao = await request(server)
      .post('/despachantes/autenticacao')
      .send({ login: despachante.login, senha: despachante.senha })
      .expect(200);
    expectNoSecret(autenticacao.body);
  });

  it('nenhuma rota de administradores devolve o hash ou a senha', async () => {
    const server = app.getHttpServer();
    const list = await asAdmin(request(server).get('/administradores'));

    expect(list.status).toBe(200);
    expectNoSecret(list.body);

    const id = list.body.items[0].id as string;

    expectNoSecret(
      (await asAdmin(request(server).put(`/administradores/${id}`)).send({
        nome: 'Administrador Geral',
      })).body,
    );
  });

  it('o usuário cadastrado sem login aparece com login nulo na resposta', async () => {
    const created = await asAdmin(
      request(app.getHttpServer()).post('/users'),
    ).send({
      name: 'Carlos Gestor',
      email: 'carlos.gestor@quimovia.com',
      password: SENHA,
      role: UserRole.SYSTEM_ADMIN,
    });

    expect(created.status).toBe(201);
    expect(created.body).toHaveProperty('login', null);
  });
});
