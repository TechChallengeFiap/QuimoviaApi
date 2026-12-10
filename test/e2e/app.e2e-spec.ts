import { jest } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '@/app.module.js';
import { AUTH_CONFIG } from '@/modules/user/infrastructure/auth/auth.config.js';
import { buildSwaggerConfig } from '@/shared/infrastructure/config/swagger.config.js';
import { PrismaService } from '@/shared/infrastructure/persistence/prisma/prisma.service.js';
import { AUDIT_LOG_REPOSITORY } from '@/modules/audit-log/domain/repositories/audit-log.repository.js';
import { AuditLogRepositoryMock } from '../mocks/audit-log-repository.mock.js';
import { TEST_AUTH_CONFIG } from '../mocks/auth-config.mock.js';
import { startTestApp } from '../mocks/test-app.fixture.js';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn(async () => {}),
        $disconnect: jest.fn(async () => {}),
      })
      .overrideProvider(AUTH_CONFIG)
      .useValue(TEST_AUTH_CONFIG)
      .overrideProvider(AUDIT_LOG_REPOSITORY)
      .useClass(AuditLogRepositoryMock)
      .compile();

    app = moduleFixture.createNestApplication();
    await startTestApp(app);
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('exige o token de acesso no Swagger só nas rotas protegidas pelo AuthGuard', () => {
    const document = SwaggerModule.createDocument(app, buildSwaggerConfig());
    const protectedOperations = Object.entries(document.paths).flatMap(
      ([path, operations]) =>
        Object.entries(operations)
          .filter(
            ([, operation]) =>
              typeof operation === 'object' &&
              operation !== null &&
              'security' in operation &&
              Array.isArray(operation.security) &&
              operation.security.length > 0,
          )
          .map(([method]) => `${method.toUpperCase()} ${path}`),
    );

    expect(document.security).toBeUndefined();
    expect(protectedOperations.sort()).toEqual([
      'DELETE /administradores/{id}',
      'DELETE /despachantes/{id}',
      'DELETE /operadores/{id}',
      'DELETE /users/{id}',
      'GET /administradores',
      'GET /despachantes',
      'GET /logs/chemical-products',
      'GET /logs/chemical-shipments',
      'GET /logs/inspections',
      'GET /logs/shipment-documents',
      'GET /logs/users',
      'GET /operadores',
      'PATCH /users/{id}',
      'PATCH /users/{id}/role',
      'POST /auth/logout',
      'POST /despachantes',
      'POST /operadores',
      'POST /users',
      'PUT /administradores/{id}',
      'PUT /despachantes/{id}',
      'PUT /operadores/{id}',
    ]);
  });

  afterEach(async () => {
    await app.close();
  });
});
