export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-muted">{note}</p>
    </div>
  );
}
