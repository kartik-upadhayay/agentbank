// Local API server: http://localhost:8787/api/*
// Vite (port 5173) forwards /api requests here, so the browser only talks to one address.

import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Import after the env file is loaded so settings are visible to the app.
const { app } = await import("./app.js");
const { warmOllama } = await import("../scripts/warm-ollama.js");

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, () => {
  console.log(`AgentBank API on http://localhost:${port}/api/health`);
  // Load the local model into memory in the background so the first payment isn't slow.
  void warmOllama().then((msg) => console.log(msg));
});
