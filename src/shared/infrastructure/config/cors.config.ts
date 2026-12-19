import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

/** Tempo que o navegador pode reaproveitar a resposta do preflight (OPTIONS). */
const PREFLIGHT_CACHE_IN_SECONDS = 600;

/**
 * Lê as origens permitidas da variável CORS_ORIGINS: endereços do front
 * separados por vírgula, como "http://localhost:3001,https://app.quimovia.com".
 *
 * Sem a variável, o CORS fica desligado e só chamadas de mesma origem (ou sem
 * navegador, como curl e Swagger) funcionam. Nunca cai em "qualquer origem".
 */
export function parseCorsOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const rawOrigins = env.CORS_ORIGINS?.split(',') ?? [];

  const origins = rawOrigins
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
    .map(normalizeOrigin);

  return [...new Set(origins)];
}

/**
 * Monta as opções de CORS, ou `null` quando nenhuma origem foi configurada.
 *
 * O token trafega no cabeçalho "Authorization: Bearer <token>" e não em cookie,
 * por isso `credentials` fica desligado e a origem precisa ser listada de forma
 * explícita (sem "*").
 */
export function buildCorsOptions(
  env: NodeJS.ProcessEnv = process.env,
): CorsOptions | null {
  const origins = parseCorsOrigins(env);

  if (origins.length === 0) {
    return null;
  }

  return {
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: PREFLIGHT_CACHE_IN_SECONDS,
  };
}

/** O navegador envia o cabeçalho Origin sem caminho nem barra final. */
function normalizeOrigin(origin: string): string {
  try {
    const { protocol, origin: normalized } = new URL(origin);

    if (protocol !== 'http:' && protocol !== 'https:') {
      throw new Error('protocolo não suportado');
    }

    return normalized;
  } catch {
    throw new Error(
      `A variável de ambiente CORS_ORIGINS contém uma origem inválida: "${origin}". Use endereços completos separados por vírgula, como http://localhost:3001.`,
    );
  }
}
