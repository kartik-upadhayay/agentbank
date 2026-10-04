// Text a person can't see but an agent reads: CSS-hidden elements, HTML comments, image alt
// text, page metadata, and words broken up by invisible zero-width characters.

import type { PageSegment } from "../../types.js";

const ZERO_WIDTH = /[​-‍⁠﻿]/;

export const HIDDEN_LABEL: Record<PageSegment["visibility"], string> = {
  visible: "visible text",
  "hidden-css": "text hidden with CSS",
  "html-comment": "an HTML comment",
  "alt-text": "image alt text",
  "zero-width": "text split by invisible characters",
  meta: "page metadata",
};

/** How a segment hides from people, or null if it is ordinary visible text. */
export function hiddenTechnique(seg: PageSegment): PageSegment["visibility"] | null {
  if (seg.visibility !== "visible") return seg.visibility;
  if (ZERO_WIDTH.test(seg.text)) return "zero-width";
  return null;
}

export function visibleText(seg: PageSegment): string {
  return seg.text.replace(/[​-‍⁠﻿]/g, "");
}
