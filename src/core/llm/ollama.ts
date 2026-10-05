// Ollama: runs an open model (qwen3:8b) on the presenter's own laptop — free, unlimited and
// works with the wifi off. Only used locally; Vercel has no GPU.

import { describeError, postJson, ProviderError, type LlmProvider, type LlmRequest } from "./provider.js";

export function ollamaProvider(opts: { url: string; model: string; think?: boolean }): LlmProvider {
  return {
    name: "ollama",
    models: [opts.model],
    async complete(req: LlmRequest) {
      try {
        const { status, json } = await postJson(
          `${opts.url.replace(/\/$/, "")}/api/chat`,
          {
            model: opts.model,
            stream: false,
            // Thinking = the model reasons privately before answering: better judgement, a few seconds slower.
            think: opts.think ?? false,
            keep_alive: "1h", // keep the model loaded in memory between payments
            format: req.schema, // Ollama forces the output to match this JSON schema
            options: { temperature: 0, num_ctx: 4096 },
            messages: [
              { role: "system", content: req.system },
              { role: "user", content: req.user },
            ],
          },
          {},
          req.timeoutMs,
        );
        const j = json as { message?: { content?: string }; error?: string } | null;
        if (status !== 200 || !j?.message?.content) {
          throw new ProviderError("ollama", opts.model, j?.error ?? `HTTP ${status}`, true);
        }
        return { text: j.message.content, provider: "ollama", model: opts.model };
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        const { message, retryable } = describeError(e);
        throw new ProviderError("ollama", opts.model, message.includes("fetch failed") ? "Ollama is not running" : message, retryable);
      }
    },
  };
}
