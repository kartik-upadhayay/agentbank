import { useEffect, useState } from "react";

type Health = { ok: boolean; runtime: string; bankKey: string; coreCheck: string };

export function Console() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div className="mx-auto max-w-xl px-4 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">Presenter console</h1>
      <p className="mt-3 text-muted">The payment firewall console is being built.</p>
      <div className="panel mt-8 p-4 text-sm">
        <div className="heading mb-2">API status</div>
        {error && <p className="text-block">API unreachable: {error}</p>}
        {!health && !error && <p className="text-muted">Checking…</p>}
        {health && (
          <dl className="mono grid grid-cols-2 gap-y-1">
            <dt className="text-muted">ok</dt>
            <dd className="text-approve">{String(health.ok)}</dd>
            <dt className="text-muted">runtime</dt>
            <dd>{health.runtime}</dd>
            <dt className="text-muted">bank key</dt>
            <dd>{health.bankKey}</dd>
            <dt className="text-muted">core check</dt>
            <dd>{health.coreCheck}</dd>
          </dl>
        )}
      </div>
    </div>
  );
}
