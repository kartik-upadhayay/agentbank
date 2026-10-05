// Google Gemini (free tier via AI Studio). We pass a JSON schema so the reply is structured.

import { describeError, postJson, ProviderError, type JsonSchema, type LlmProvider, type LlmRequest } from "./provider.js";

export function geminiProvider(opts: { apiKey: string; models: string[] }): LlmProvider {
  return {
    name: "gemini",
    models: opts.models,
    async complete(req: LlmRequest) {
      let last: ProviderError | null = null;
      for (const model of opts.models) {
        try {
          const { status, json } = await postJson(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              systemInstruction: { parts: [{ text: req.system }] },
              contents: [{ role: "user", parts: [{ text: req.user }] }],
              generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: toGeminiSchema(req.schema) },
            },
            { "x-goog-api-key": opts.apiKey },
            req.timeoutMs,
          );
          const j = json as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string } } | null;
          const text = j?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (status === 200 && text) return { text, provider: "gemini", model };
          const retryable = status === 429 || status === 404 || status >= 500 || status === 200;
          last = new ProviderError("gemini", model, j?.error?.message?.slice(0, 160) ?? `HTTP ${status}`, retryable);
          if (!retryable) throw last;
        } catch (e) {
          if (e instanceof ProviderError && !e.retryable) throw e;
          const { message } = describeError(e);
          last = e instanceof ProviderError ? e : new ProviderError("gemini", model, message, true);
        }
      }
      throw last ?? new ProviderError("gemini", "-", "no models configured", false);
    },
  };
}

/** Gemini accepts an OpenAPI-style subset of JSON Schema — drop keywords it rejects. */
function toGeminiSchema(schema: JsonSchema): JsonSchema {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "additionalProperties" || k === "$schema" || k === "maxItems" || k === "maxLength") continue;
      out[k] = walk(v);
    }
    // Gemini orders output fields alphabetically unless told otherwise — keep our order.
    if (out.properties && typeof out.properties === "object") out.propertyOrdering = Object.keys(out.properties);
    return out;
  };
  return walk(schema) as JsonSchema;
}
