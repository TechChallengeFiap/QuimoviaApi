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

  it('pede o token no Swagger em todas as rotas, menos nas públicas (#62)', () => {
    const document = SwaggerModule.createDocument(app, buildSwaggerConfig());
    const operations = Object.entries(document.paths).flatMap(
      ([path, pathItem]) =>
        Object.entries(pathItem)
          .filter(([method]) =>
            ['get', 'post', 'put', 'patch', 'delete'].includes(method),
          )
          .map(([method, operation]) => ({
            name: `${method.toUpperCase()} ${path}`,
            secured:
              typeof operation === 'object' &&
              operation !== null &&
              'security' in operation &&
              Array.isArray(operation.security) &&
              operation.security.length > 0,
          })),
    );

    expect(document.security).toBeUndefined();
    expect(operations.length).toBeGreaterThan(50);
    // Esta é a lista inteira de rotas sem token. Incluir uma rota aqui exige
    // marcá-la com @Public() no controller e justificar no PR.
    expect(
      operations
        .filter((operation) => !operation.secured)
        .map((operation) => operation.name)
        .sort(),
    ).toEqual([
      'GET /',
      'POST /auth/login',
      'POST /despachantes/autenticacao',
      'POST /operadores/autenticacao',
    ]);
  });

  afterEach(async () => {
    await app.close();
  });
});
