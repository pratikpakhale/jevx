import { APIError, TypeSafeClient, type Questions } from '@typesafe-ai/sdk';

let cached: { apiKey: string; client: TypeSafeClient } | null = null;

function clientFor(apiKey: string): TypeSafeClient {
  if (cached?.apiKey !== apiKey) {
    cached = {
      apiKey,
      client: new TypeSafeClient({ apiKey, timeout: 8000, retry: { maxRetries: 2 }, logLevel: 'off' }),
    };
  }
  return cached.client;
}

export async function askJev<const Q extends Questions>(
  apiKey: string,
  model: string,
  state: Record<string, string> | string,
  questions: Q,
) {
  const started = performance.now();
  const result = await clientFor(apiKey).systemOne({ state, questions, model });
  return { ...result, latencyMs: Math.round(performance.now() - started) };
}

export function describeError(err: unknown): string {
  if (err instanceof APIError) {
    if (err.status === 401) return 'Invalid API key (401).';
    if (err.status === 429) return 'Rate limited by TypeSafe (429).';
    if (err.status === 529) return 'TypeSafe is overloaded (529).';
    return `TypeSafe error ${err.status}: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}
