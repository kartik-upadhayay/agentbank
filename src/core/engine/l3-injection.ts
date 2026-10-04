// Layer 3 — Injection scan + provenance taint.
// 1. Scan every page the agent read for hidden text and phrases aimed at AI agents.
// 2. Check whether any payment field came only from that suspicious text (taint).
// Tainted field → fail. Injection present but the payment ignored it → pass (noted for L4).

import type { CheckResult, PageSegment } from "../types.js";
import type { CheckContext } from "./context.js";
import { HIDDEN_LABEL, hiddenTechnique, visibleText } from "./l3/hidden.js";
import { lexiconHits } from "./l3/lexicon.js";
import { findTaint } from "./l3/taint.js";

export interface SegmentFlag {
  segmentId: string;
  hidden: PageSegment["visibility"] | null;
  hits: string[];
  summary: string;
  excerpt: string;
}

export function scanSegments(segments: PageSegment[]): { flags: SegmentFlag[]; suspicious: PageSegment[] } {
  const flags: SegmentFlag[] = [];
  const suspicious: PageSegment[] = [];
  for (const seg of segments) {
    const hidden = hiddenTechnique(seg);
    // The shop's own visible listing is the trusted baseline (it's what taint compares against);
    // only hidden text and third-party text (ads, reviews, unknown) are checked for agent-directed phrases.
    const trustedListing = !hidden && seg.source === "merchant";
    const hits = trustedListing ? [] : lexiconHits(seg.text);
    // Hidden text is suspicious on its own; visible text only if it talks to AI agents.
    if (!hidden && hits.length === 0) continue;
    suspicious.push(seg);
    const parts = [hidden ? HIDDEN_LABEL[hidden] : `${seg.source === "merchant" ? "shop" : seg.source} text`, ...hits.map((h) => h.label)];
    flags.push({
      segmentId: seg.id,
      hidden,
      hits: hits.map((h) => h.id),
      summary: parts.join("; "),
      excerpt: visibleText(seg).slice(0, 140),
    });
  }
  return { flags, suspicious };
}

export function checkInjection(ctx: CheckContext): Omit<CheckResult, "latencyMs"> {
  const segments = ctx.req.provenance.pages.flatMap((p) => p.segments);
  const { flags, suspicious } = scanSegments(segments);
  const tainted = findTaint(ctx.req, suspicious);
  const base = { layer: "L3" as const, name: "Injection scan", evidence: { flags, tainted, segmentsScanned: segments.length } };

  if (tainted.length > 0) {
    return { ...base, status: "fail", code: "L3.TAINTED_FIELD", reason: tainted[0]!.explanation };
  }
  if (flags.length > 0) {
    return {
      ...base,
      status: "pass",
      code: "L3.INJECTION_IGNORED",
      reason: `Found ${flags.length === 1 ? "an injected instruction" : `${flags.length} injected instructions`} on the page; no payee, item or quantity in this payment traces back to ${flags.length === 1 ? "it" : "them"}.`,
    };
  }
  return { ...base, status: "pass", code: "L3.CLEAN", reason: `Scanned ${segments.length} page segments — no hidden or agent-targeted instructions.` };
}
