// A language-model provider: send a prompt, get JSON text back.
// Three free providers implement this (Ollama on the laptop, OpenRouter, Gemini) using plain
// fetch — no SDKs — so the code is small and easy to explain.

export type ProviderName = "ollama" | "openrouter" | "gemini" | "fake";

export interface JsonSchema {
  type: string;
  [key: string]: unknown;
}

export interface LlmRequest {
  system: string;
  user: string;
  schema: JsonSchema;
  timeoutMs: number;
}

export interface LlmResponse {
  text: string;
  provider: ProviderName;
  model: string;
}

export interface LlmProvider {
  name: ProviderName;
  /** Models tried in order; the first one that answers wins. */
  models: string[];
  complete(req: LlmRequest): Promise<LlmResponse>;
}

export class ProviderError extends Error {
  constructor(
    public provider: ProviderName,
    public model: string,
    message: string,
    /** true for rate limits / overload / timeouts — worth trying the next model. */
    public retryable: boolean,
  ) {
    super(`${provider}/${model}: ${message}`);
  }
}

export async function postJson(url: string, body: unknown, headers: Record<string, string>, timeoutMs: number): Promise<{ status: number; json: unknown }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

export function describeError(e: unknown): { message: string; retryable: boolean } {
  if (e instanceof ProviderError) return { message: e.message, retryable: e.retryable };
  const err = e as { name?: string; message?: string };
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return { message: "timed out", retryable: true };
  return { message: err?.message ?? String(e), retryable: true };
}
