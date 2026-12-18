import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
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
import { User } from '@/modules/user/domain/entities/user.entity.js';
import { UserRole } from '@/modules/user/domain/enums/user-role.enum.js';
import { SESSION_REPOSITORY } from '@/modules/user/domain/repositories/session.repository.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '@/modules/user/domain/repositories/user.repository.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { INSUFFICIENT_ROLE_MESSAGE } from '@/modules/user/infrastructure/auth/roles.guard.js';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { MISSING_ACCESS_TOKEN_MESSAGE } from '@/shared/presentation/decorators/api-requires-authentication.decorator.js';
import { DomainExceptionFilter } from '@/shared/presentation/filters/domain-exception.filter.js';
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
 * #62: na aplicação completa, toda rota exige login (menos as de autenticação
 * e a verificação de saúde) e só Operador ou Administrador alteram dados; o
 * Despachante só consulta. Cobre ao menos uma consulta e uma alteração de cada
 * módulo, com os guards globais do AppModule.
 */
type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Route = { method: Method; path: string };

const ID = randomUUID();
const PASSWORD = 'S3nhaForte!';

/** Uma consulta de cada módulo: exige login, mas qualquer perfil pode. */
const READ_ROUTES: Route[] = [
  { method: 'get', path: '/chemical-products' },
  { method: 'get', path: `/chemical-products/${ID}/lots` },
  { method: 'get', path: `/chemical-products/${ID}/documents` },
  { method: 'get', path: '/chemical-shipment' },
  { method: 'get', path: `/chemical-shipment/${ID}/transitions` },
  { method: 'get', path: `/chemical-shipment/${ID}/status-history` },
  { method: 'get', path: '/shipment-documents' },
  { method: 'get', path: '/inspections' },
  { method: 'get', path: '/users' },
  { method: 'get', path: `/users/${ID}` },
  { method: 'get', path: '/operadores' },
  { method: 'get', path: '/despachantes' },
];

/** Uma alteração de cada módulo: só Operador ou Administrador (padrão). */
const WRITE_ROUTES: Route[] = [
  { method: 'post', path: '/chemical-products' },
  { method: 'patch', path: `/chemical-products/${ID}` },
  { method: 'delete', path: `/chemical-products/${ID}` },
  { method: 'post', path: `/chemical-products/${ID}/lots` },
  { method: 'post', path: `/chemical-products/${ID}/documents` },
  { method: 'post', path: '/chemical-shipment' },
  { method: 'patch', path: `/chemical-shipment/${ID}/status` },
  { method: 'delete', path: `/chemical-shipment/${ID}` },
  { method: 'post', path: '/shipment-documents' },
  { method: 'delete', path: `/shipment-documents/${ID}` },
  { method: 'post', path: '/inspections' },
  { method: 'patch', path: `/inspections/${ID}` },
  { method: 'post', path: '/users/shippers' },
];

const label = ({ method, path }: Route) =>
  `${method.toUpperCase()} ${path.replace(ID, ':id')}`;

describe('Proteção das rotas (#62, e2e)', () => {
  let app: INestApplication;
  let tokens: Record<'admin' | 'operator' | 'dispatcher', string>;

  const call = (route: Route, token?: string) => {
    const pending = request(app.getHttpServer())[route.method](route.path);
    return token ? pending.set('Authorization', `Bearer ${token}`) : pending;
  };

  async function loginAs(users: UserRepository, role: UserRole) {
    const email = `${role.toLowerCase()}-${randomUUID()}@quimovia.com`;
    await users.create(
      User.create({
        name: `Usuário ${role}`,
        email,
        passwordHash: `hash:${PASSWORD}`,
        role,
      }),
    );
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);

    return response.body.accessToken as string;
  }

  beforeAll(async () => {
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

    const users = app.get<UserRepository>(USER_REPOSITORY);
    tokens = {
      admin: await loginAs(users, UserRole.SYSTEM_ADMIN),
      operator: await loginAs(users, UserRole.PORT_OPERATOR),
      dispatcher: await loginAs(users, UserRole.SHIPPER_DRIVER),
    };
  });

  afterAll(async () => {
    await app.close();
  });

  describe('sem token', () => {
    it.each([...READ_ROUTES, ...WRITE_ROUTES].map((r) => [label(r), r]))(
      '%s responde 401 no formato padrão',
      async (_name, route) => {
        const response = await call(route as Route).expect(401);

        expect(response.body).toEqual({
          message: MISSING_ACCESS_TOKEN_MESSAGE,
          error: 'Unauthorized',
          statusCode: 401,
        });
      },
    );

    it('responde 401 com token inválido', async () => {
      await call(READ_ROUTES[0], 'token-que-nao-existe').expect(401);
    });

    it('deixa abertas só as rotas de login; até GET / pede token', async () => {
      await request(app.getHttpServer()).get('/').expect(401);
      await request(app.getHttpServer())
        .get('/')
        .set('Authorization', `Bearer ${tokens.dispatcher}`)
        .expect(200)
        .expect('Hello World!');

      // Sem corpo, o login falha na validação (400), não na autenticação (401).
      for (const path of [
        '/auth/login',
        '/operadores/autenticacao',
        '/despachantes/autenticacao',
      ]) {
        const response = await request(app.getHttpServer()).post(path).send({});
        expect(response.status).toBe(400);
      }
    });
  });

  describe('Despachante (só consulta)', () => {
    it.each(READ_ROUTES.map((r) => [label(r), r]))(
      '%s: consulta liberada',
      async (_name, route) => {
        const response = await call(route as Route, tokens.dispatcher);

        expect([401, 403]).not.toContain(response.status);
      },
    );

    it.each(WRITE_ROUTES.map((r) => [label(r), r]))(
      '%s: alteração recusada com 403',
      async (_name, route) => {
        const response = await call(route as Route, tokens.dispatcher)
          .send({})
          .expect(403);

        expect(response.body).toEqual({
          message: INSUFFICIENT_ROLE_MESSAGE,
          error: 'Forbidden',
          statusCode: 403,
        });
      },
    );

    it('pode encerrar a própria sessão (logout aceita qualquer perfil)', async () => {
      const token = await loginAs(
        app.get<UserRepository>(USER_REPOSITORY),
        UserRole.SHIPPER_DRIVER,
      );

      await request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .expect(204);
      await call(READ_ROUTES[0], token).expect(401);
    });
  });

  describe.each([
    ['Operador', 'operator'],
    ['Administrador', 'admin'],
  ] as const)('%s (pode alterar dados)', (_role, key) => {
    it.each(WRITE_ROUTES.map((r) => [label(r), r]))(
      '%s: passa pelos guards',
      async (_name, route) => {
        // Corpo vazio: a resposta é de validação ou de recurso inexistente,
        // nunca 401 ou 403, o que prova que o perfil foi aceito.
        const response = await call(route as Route, tokens[key]).send({});

        expect([401, 403]).not.toContain(response.status);
      },
    );
  });

  it('mantém as regras próprias de @Roles(): só o administrador vê os logs', async () => {
    await call({ method: 'get', path: '/logs/users' }, tokens.operator).expect(
      403,
    );
    await call({ method: 'get', path: '/logs/users' }, tokens.admin).expect(
      200,
    );
  });
});
