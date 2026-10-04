// Loads the local Ollama model into memory so the first real payment answers quickly.
// Runs automatically when `npm run dev` starts; also runnable on its own: npm run warm

import { pathToFileURL } from "node:url";

export async function warmOllama(): Promise<string> {
  const chain = (process.env.LLM_CHAIN ?? "ollama,openrouter,gemini").split(",");
  if (!chain.includes("ollama")) return "Ollama not in LLM_CHAIN — skipping warm-up.";
  const url = (process.env.OLLAMA_URL ?? "http://127.0.0.1:11434").replace(/\/$/, "");
  const model = process.env.OLLAMA_MODEL ?? "qwen3:8b";
  const t0 = Date.now();
  try {
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      body: JSON.stringify({ model, stream: false, think: false, keep_alive: "1h", messages: [{ role: "user", content: "Reply OK" }], options: { num_ctx: 4096, num_predict: 2 } }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) return `Ollama warm-up failed: HTTP ${res.status} (is the model pulled? ollama pull ${model})`;
    const ps = await fetch(`${url}/api/ps`).then((r) => r.json() as Promise<{ models?: { name: string; size_vram?: number; size?: number }[] }>).catch(() => null);
    const m = ps?.models?.find((x) => x.name.startsWith(model.split(":")[0]!));
    const where = m && m.size && m.size_vram ? (m.size_vram >= m.size * 0.9 ? "GPU" : m.size_vram > 0 ? "partly GPU" : "CPU") : "unknown";
    return `Ollama ${model} warmed in ${Date.now() - t0} ms (running on ${where}).`;
  } catch (e) {
    return `Ollama not reachable (${(e as Error).message}). L4 will use cloud models.`;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* optional */
  }
  console.log(await warmOllama());
}
