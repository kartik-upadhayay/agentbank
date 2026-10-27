// OpenRouter: one API for many hosted models, including free ones (":free" model ids).
// Free tier: about 20 requests/minute and 50/day, so we cache and budget every call.
// Free models get rate-limited often, so we try several in order.

import { describeError, postJson, ProviderError, type LlmProvider, type LlmRequest } from "./provider.js";

export function openRouterProvider(opts: { apiKey: string; models: string[] }): LlmProvider {
  return {
    name: "openrouter",
    models: opts.models,
    async complete(req: LlmRequest) {
      let last: ProviderError | null = null;
      for (const model of opts.models) {
        try {
          const { status, json } = await postJson(
            "https://openrouter.ai/api/v1/chat/completions",
            {
              model,
              temperature: 0,
              response_format: { type: "json_object" },
              messages: [
                { role: "system", content: `${req.system}\n\nReply with one JSON object matching this schema:\n${JSON.stringify(req.schema)}` },
                { role: "user", content: req.user },
              ],
            },
            { Authorization: `Bearer ${opts.apiKey}`, "X-Title": "AgentBank" },
            req.timeoutMs,
          );
          const j = json as { choices?: { message?: { content?: string } }[]; error?: { message?: string } } | null;
          const text = j?.choices?.[0]?.message?.content;
          if (status === 200 && text) return { text, provider: "openrouter", model };
          // 404 = this model was withdrawn or is no longer free — try the next one.
          const retryable = status === 429 || status === 404 || status >= 500 || status === 200;
          last = new ProviderError("openrouter", model, j?.error?.message ?? `HTTP ${status}`, retryable);
          if (!retryable) throw last;
        } catch (e) {
          if (e instanceof ProviderError && !e.retryable) throw e;
          const { message } = describeError(e);
          last = e instanceof ProviderError ? e : new ProviderError("openrouter", model, message, true);
        }
      }
      throw last ?? new ProviderError("openrouter", "-", "no models configured", false);
    },
  };
}
