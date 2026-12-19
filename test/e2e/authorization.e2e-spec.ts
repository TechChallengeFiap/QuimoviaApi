import { jest } from '@jest/globals';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '@/app.module.js';
import { AUDIT_LOG_REPOSITORY } from '@/modules/audit-log/domain/repositories/audit-log.repository.js';
import { CHEMICAL_PRODUCT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/chemical-product.repository.js';
import { LOT_REPOSITORY } from '@/modules/chemical-products/domain/repositories/lot.repository.js';
import { CHEMICAL_SHIPMENT_REPOSITORY } from '@/modules/chemical-shipment/domain/repositories/chemical-shipment.repository.js';
import { SHIPMENT_DOCUMENT_REPOSITORY } from '@/modules/document-compliance/domain/repositories/shipment-document.repository.js';
import { INSPECTION_REPOSITORY } from '@/modules/inspection/domain/repositories/inspection.repository.js';
import { PASSWORD_HASHER } from '@/modules/user/application/contracts/password-hasher.contract.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import { USER_REPOSITORY } from '@/modules/user/domain/repositories/user.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { buildSwaggerConfig } from '@/shared/infrastructure/config/swagger.config.js';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
import { loginAsAdmin } from '../mocks/admin-session.mock.js';
import { AuditLogRepositoryMock } from '../mocks/audit-log-repository.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { ChemicalProductRepositoryMock } from '../mocks/chemical-product-repository.mock.js';
import { ChemicalShipmentMock } from '../mocks/chemical-shipment.mock.js';
import { InspectionRepositoryMock } from '../mocks/inspection-repository.mock.js';
import { LotRepositoryMock } from '../mocks/lot-repository.mock.js';
import { PasswordHasherMock } from '../mocks/password-hasher.mock.js';
import { SessionRepositoryMock } from '../mocks/session-repository.mock.js';
import { ShipmentDocumentRepositoryMock } from '../mocks/shipment-document-repository.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';
import { UserRepositoryMock } from '../mocks/user-repository.mock.js';

/**
 * #65: autenticação e autorização pelo caminho que o front usa, com os guards
 * globais do AppModule. Complementa route-protection.e2e-spec.ts (amostra por
 * módulo) e as suítes de /operadores e /despachantes (cadastro e login).
 */
const PASSWORD = 'S3nhaForte!';
const ONE_HOUR_MS = 60 * 60 * 1000;

/** Rotas de login: as únicas abertas a quem não tem sessão. */
const PUBLIC_ROUTES = new Set([
  'post /auth/login',
  'post /operadores/autenticacao',
  'post /despachantes/autenticacao',
]);

/** Alterações abertas a qualquer perfil, porque só alcançam os dados de quem chama. */
const OWN_DATA_ROUTES = new Set(['post /auth/logout', 'patch /users/{id}']);

const WRITE_METHODS = ['post', 'put', 'patch', 'delete'] as const;
type Method = 'get' | (typeof WRITE_METHODS)[number];

describe('Autenticação e autorização (#65, e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let operatorId: string;
  let tokens: Record<'operador' | 'despachante', string>;
  let productId: string;
  let shipmentId: string;

  const call = (method: Method, path: string, token?: string) => {
    const pending = request(app.getHttpServer())[method](path);
    return token ? pending.set('Authorization', `Bearer ${token}`) : pending;
  };

  const login = (profile: 'operadores' | 'despachantes', senha = PASSWORD) =>
    call('post', `/${profile}/autenticacao`).send({
      login: `teste.${profile}`,
      senha,
    });

  const register = (profile: 'operadores' | 'despachantes', token: string) =>
    call('post', `/${profile}`, token)
      .send({
        nome: `Teste ${profile}`,
        email: `${profile}@quimovia.com`,
        login: `teste.${profile}`,
        senha: PASSWORD,
      })
      .expect(201);

  const newProduct = (code: string) => ({
    code,
    technicalName: 'Ácido sulfúrico',
    unNumber: '1830',
    riskClass: 'CORROSIVE_SUBSTANCES',
    physicalState: 'LIQUID',
    status: 'ACTIVE',
    responsibleUserId: operatorId,
  });

  const newShipment = (code: string) => ({
    code,
    productId,
    quantityProduct: 100,
    unit: 'kg',
    origin: 'Santos',
    destination: 'Mauá',
    responsibleUserId: operatorId,
    documentsIds: 'DOC-1',
  });

  beforeEach(async () => {
    // Os casos de uso registram no log os erros esperados (401, 403, 422).
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $connect: async () => {}, $disconnect: async () => {} })
      .overrideProvider(AUTH_CONFIG)
      .useValue(TEST_AUTH_CONFIG)
      .overrideProvider(PASSWORD_HASHER)
      .useClass(PasswordHasherMock)
      .overrideProvider(USER_REPOSITORY)
      .useClass(UserRepositoryMock)
      .overrideProvider(SESSION_REPOSITORY)
      .useClass(SessionRepositoryMock)
      .overrideProvider(CHEMICAL_PRODUCT_REPOSITORY)
      .useClass(ChemicalProductRepositoryMock)
      .overrideProvider(LOT_REPOSITORY)
      .useClass(LotRepositoryMock)
      .overrideProvider(CHEMICAL_SHIPMENT_REPOSITORY)
      .useClass(ChemicalShipmentMock)
      .overrideProvider(SHIPMENT_DOCUMENT_REPOSITORY)
      .useClass(ShipmentDocumentRepositoryMock)
      .overrideProvider(INSPECTION_REPOSITORY)
      .useClass(InspectionRepositoryMock)
      .overrideProvider(AUDIT_LOG_REPOSITORY)
      .useClass(AuditLogRepositoryMock)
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
    operatorId = (await register('operadores', adminToken)).body.id;
    await register('despachantes', adminToken);
    tokens = {
      operador: (await login('operadores').expect(200)).body.accessToken,
      despachante: (await login('despachantes').expect(200)).body.accessToken,
    };

    productId = (
      await call('post', '/chemical-products', tokens.operador)
        .send(newProduct('BASE-1'))
        .expect(201)
    ).body.id;
    shipmentId = (
      await call('post', '/chemical-shipment', tokens.operador)
        .send(newShipment('CARGA-1'))
        .expect(201)
    ).body.id;
  });

  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    await app?.close();
  });

  describe('login', () => {
    it.each(['operadores', 'despachantes'] as const)(
      '/%s: senha errada responde 401 e não devolve token',
      async (profile) => {
        const { body } = await login(profile, 'SenhaErrada!').expect(401);

        expect(body.accessToken).toBeUndefined();
      },
    );

    it('o login de um perfil não entra pela rota do outro', async () => {
      await call('post', '/despachantes/autenticacao')
        .send({ login: 'teste.operadores', senha: PASSWORD })
        .expect(401);
      await call('post', '/operadores/autenticacao')
        .send({ login: 'teste.despachantes', senha: PASSWORD })
        .expect(401);
    });
  });

  describe('sessão', () => {
    it.each(['operador', 'despachante'] as const)(
      '%s: a sessão vencida deixa de valer',
      async (profile) => {
        await call('get', '/chemical-shipment', tokens[profile]).expect(200);

        // Só o relógio é simulado: os timers do servidor HTTP continuam reais.
        jest.useFakeTimers({
          now: Date.now() + ONE_HOUR_MS + 1000,
          doNotFake: [
            'hrtime',
            'nextTick',
            'performance',
            'queueMicrotask',
            'setImmediate',
            'clearImmediate',
            'setInterval',
            'clearInterval',
            'setTimeout',
            'clearTimeout',
          ],
        });

        await call('get', '/chemical-shipment', tokens[profile]).expect(401);
      },
    );

    it('a sessão encerrada no logout deixa de valer, e só ela', async () => {
      const other = (await login('despachantes').expect(200)).body.accessToken;

      await call('post', '/auth/logout', tokens.despachante).expect(204);

      await call('get', '/chemical-shipment', tokens.despachante).expect(401);
      await call('get', '/chemical-shipment', other).expect(200);
    });
  });

  describe('despachante com dados válidos', () => {
    it('não cria nem altera produto', async () => {
      const token = tokens.despachante;

      await call('post', '/chemical-products', token)
        .send(newProduct('NOVO-1'))
        .expect(403);
      await call('patch', `/chemical-products/${productId}`, token)
        .send({ technicalName: 'Outro nome' })
        .expect(403);
      await call(
        'post',
        `/chemical-products/${productId}/deactivate`,
        token,
      ).expect(403);

      const { body } = await call('get', '/chemical-products', token).expect(
        200,
      );
      expect(body.total).toBe(1);
      expect(body.items[0]).toMatchObject({
        technicalName: 'Ácido sulfúrico',
        status: 'ACTIVE',
      });
    });

    it('não cria nem altera carga', async () => {
      const token = tokens.despachante;

      await call('post', '/chemical-shipment', token)
        .send(newShipment('CARGA-2'))
        .expect(403);
      await call('patch', `/chemical-shipment/${shipmentId}`, token)
        .send({ quantityProduct: 1 })
        .expect(403);
      await call('patch', `/chemical-shipment/${shipmentId}/status`, token)
        .send({ status: 'ANALYZING' })
        .expect(403);
      await call(
        'patch',
        `/chemical-shipment/${shipmentId}/cancel`,
        token,
      ).expect(403);

      const { body } = await call('get', '/chemical-shipment', token).expect(
        200,
      );
      expect(body.total).toBe(1);
      expect(body.items[0]).toMatchObject({
        quantityProduct: 100,
        status: 'REGISTERED',
      });
    });

    it('as mesmas alterações são aceitas para o operador', async () => {
      const token = tokens.operador;

      await call('patch', `/chemical-products/${productId}`, token)
        .send({ technicalName: 'Outro nome' })
        .expect(200);
      await call('patch', `/chemical-shipment/${shipmentId}`, token)
        .send({ quantityProduct: 1 })
        .expect(200);
      await call('patch', `/chemical-shipment/${shipmentId}/status`, token)
        .send({ status: 'ANALYZING' })
        .expect(200);
    });
  });

  describe('cadastro de usuários', () => {
    it.each(['operador', 'despachante'] as const)(
      '%s não cadastra, altera nem exclui operador',
      async (profile) => {
        const token = tokens[profile];

        await call('post', '/operadores', token)
          .send({
            nome: 'Intruso',
            email: 'intruso@quimovia.com',
            login: 'intruso',
            senha: PASSWORD,
          })
          .expect(403);
        await call('put', `/operadores/${operatorId}`, token)
          .send({ nome: 'Alterado' })
          .expect(403);
        await call('delete', `/operadores/${operatorId}`, token).expect(403);

        const { body } = await call('get', '/operadores', adminToken).expect(
          200,
        );
        expect(body.items).toHaveLength(1);
        expect(body.items[0].name).toBe('Teste operadores');
      },
    );

    it.each(['operador', 'despachante'] as const)(
      '%s não promove ninguém a administrador',
      async (profile) => {
        await call('patch', `/users/${operatorId}/role`, tokens[profile])
          .send({ role: 'SYSTEM_ADMIN' })
          .expect(403);
      },
    );

    it('o despachante não altera os dados de outro usuário', async () => {
      await call('patch', `/users/${operatorId}`, tokens.despachante)
        .send({ name: 'Alterado' })
        .expect(403);
    });
  });

  /**
   * As rotas saem do próprio Swagger: uma rota nova entra aqui sozinha e o
   * teste falha se ela nascer aberta.
   */
  describe('todas as rotas da API', () => {
    function routes(): { method: Method; template: string; path: string }[] {
      const { paths } = SwaggerModule.createDocument(app, buildSwaggerConfig());

      return Object.entries(paths).flatMap(([template, operations]) =>
        (['get', ...WRITE_METHODS] as const)
          .filter((method) => operations[method])
          .map((method) => ({
            method,
            template: `${method} ${template}`,
            path: template.replaceAll(/\{\w+\}/g, randomUUID()),
          })),
      );
    }

    it('sem token, só o login é aberto', async () => {
      const open: string[] = [];

      for (const { method, template, path } of routes()) {
        const { status } = await call(method, path);
        if (status !== 401) open.push(template);
      }

      // Sem corpo, o login para na validação (400), e não na autenticação.
      expect(new Set(open)).toEqual(PUBLIC_ROUTES);
    });

    it('o despachante recebe 403 em toda alteração', async () => {
      const allowed: string[] = [];
      const writes = routes().filter(
        ({ method, template }) =>
          method !== 'get' &&
          !PUBLIC_ROUTES.has(template) &&
          !OWN_DATA_ROUTES.has(template),
      );

      for (const { method, template, path } of writes) {
        const { status } = await call(method, path, tokens.despachante);
        if (status !== 403) allowed.push(`${template} -> ${status}`);
      }

      expect(writes.length).toBeGreaterThan(30);
      expect(allowed).toEqual([]);
    });
  });
});
