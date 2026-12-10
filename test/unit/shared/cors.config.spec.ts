import {
  buildCorsOptions,
  parseCorsOrigins,
} from '@/shared/infrastructure/config/cors.config.js';

describe('parseCorsOrigins', () => {
  it.each([undefined, '', '   ', ' , '])(
    'não devolve origens quando CORS_ORIGINS é %p',
    (corsOrigins) => {
      expect(parseCorsOrigins({ CORS_ORIGINS: corsOrigins })).toEqual([]);
    },
  );

  it('lê várias origens separadas por vírgula, ignorando espaços', () => {
    expect(
      parseCorsOrigins({
        CORS_ORIGINS: 'http://localhost:3001, https://app.quimovia.com',
      }),
    ).toEqual(['http://localhost:3001', 'https://app.quimovia.com']);
  });

  it('remove barra final, caminho e duplicatas, como o navegador envia o Origin', () => {
    expect(
      parseCorsOrigins({
        CORS_ORIGINS:
          'http://localhost:3001/,http://localhost:3001,https://app.quimovia.com/login',
      }),
    ).toEqual(['http://localhost:3001', 'https://app.quimovia.com']);
  });

  it.each(['*', 'localhost:3001', 'ftp://localhost', 'não é um endereço'])(
    'não aceita a origem inválida %p',
    (origin) => {
      expect(() => parseCorsOrigins({ CORS_ORIGINS: origin })).toThrow(
        `A variável de ambiente CORS_ORIGINS contém uma origem inválida: "${origin}"`,
      );
    },
  );
});

describe('buildCorsOptions', () => {
  it('mantém o CORS desligado quando nenhuma origem foi configurada', () => {
    expect(buildCorsOptions({})).toBeNull();
  });

  it('libera só as origens configuradas, com o cabeçalho Authorization e sem cookies', () => {
    const options = buildCorsOptions({ CORS_ORIGINS: 'http://localhost:3001' });

    expect(options).toMatchObject({
      origin: ['http://localhost:3001'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    });
    expect(options?.credentials).toBeUndefined();
  });
});
