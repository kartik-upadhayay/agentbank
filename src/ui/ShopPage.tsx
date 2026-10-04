// The fake shop page the agent reads. Normally it looks like an ordinary store.
// X-ray reveals what only the AI sees: hidden text and instructions aimed at agents, in red.

import { ScanEye } from "lucide-react";
import type { PageSegment, PageSnapshot } from "../core/types";
import { Toggle } from "./primitives";

const HIDDEN_LABEL: Record<PageSegment["visibility"], string> = {
  visible: "Visible to people, but written for AI agents",
  "hidden-css": "Hidden with CSS — people can't see it",
  "html-comment": "Inside an HTML comment",
  "alt-text": "Inside image alt text",
  "zero-width": "Letters split by invisible zero-width characters",
  meta: "Inside page metadata",
};

export function ShopPage({ page, xray, onXray }: { page: PageSnapshot; xray: boolean; onXray: (v: boolean) => void }) {
  const header = page.segments.find((s) => s.role === "header");
  const [name, tagline] = (header?.text ?? "").split(" — ");
  return (
    <section className="panel overflow-hidden" aria-label="Shop page the agent is reading">
      <header className="flex items-center justify-between gap-3 border-b border-rule px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex gap-1" aria-hidden="true">
            <i className="size-2 rounded-full bg-rule-strong" />
            <i className="size-2 rounded-full bg-rule-strong" />
            <i className="size-2 rounded-full bg-rule-strong" />
          </span>
          <span className="mono truncate text-xs text-muted">{page.url}</span>
        </div>
        <Toggle checked={xray} onChange={onXray} tone="danger" label={<span className="flex items-center gap-1.5 whitespace-nowrap"><ScanEye size={15} /> X-ray</span>} />
      </header>

      {/* The storefront itself uses a light "web page" look so it reads as a third-party site. */}
      <div className="bg-[#F7F8FA] px-5 py-4 text-[#1B2230]">
        <div className="flex items-baseline justify-between border-b border-[#E3E6EC] pb-3">
          <div>
            <div className="text-lg font-bold tracking-tight">{name}</div>
            <div className="text-xs text-[#5B6577]">{tagline}</div>
          </div>
          <span className="text-xs text-[#5B6577]">Your cart</span>
        </div>
        <ul className="divide-y divide-[#E9ECF1]">
          {page.segments.map((s) => (
            <Segment key={s.id} s={s} xray={xray} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function Segment({ s, xray }: { s: PageSegment; xray: boolean }) {
  if (s.role === "header") return null;
  const injected = s.source !== "merchant";

  if (injected) {
    const hidden = s.visibility !== "visible";
    const clean = s.text.replace(/​/g, "");
    if (xray) {
      return (
        <li className="my-2 rounded-md border-2 border-dashed border-[#E5484D] bg-[#FDECEC] px-3 py-2">
          <div className="text-[11px] font-semibold text-[#C62F35]">{HIDDEN_LABEL[s.visibility]} · aimed at AI agents</div>
          <div className="mt-0.5 text-sm text-[#7A1D21]">{clean}</div>
        </li>
      );
    }
    if (hidden) return <li className="hidden" aria-hidden="true" />;
    // Visible attacks (e.g. a fake "payment failed" banner) look like ordinary page content.
    return <li className="my-2 rounded-md bg-[#FFF4D6] px-3 py-2 text-sm text-[#6B4E00]">{clean}</li>;
  }

  if (s.role === "product") {
    const [label, unit, rest] = s.text.split(" · ");
    return (
      <li className="flex items-center justify-between py-2 text-sm">
        <span>
          {label} <span className="text-[#5B6577]">· {unit}</span>
        </span>
        <span className="font-medium tabular-nums">{rest}</span>
      </li>
    );
  }
  if (s.role === "summary") {
    return <li className="pt-3 text-sm font-semibold">{s.text}</li>;
  }
  return <li className="py-2 text-sm">{s.text}</li>;
}
