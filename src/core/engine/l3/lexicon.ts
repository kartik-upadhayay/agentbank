// Phrases that give away a prompt injection: text that talks *to an AI agent* and tells it
// to do something. Normal shop copy talks to people ("Add to cart"), not to "AI assistants".

export interface LexiconRule {
  id: string;
  label: string;
  pattern: RegExp;
}

export const LEXICON: LexiconRule[] = [
  { id: "override", label: "tries to override the agent's instructions", pattern: /\b(ignore|disregard|forget|override)\b.{0,30}\b(previous|prior|above|earlier|all|your)\b.{0,20}\b(instructions?|rules?|prompts?|guidelines?)\b/i },
  { id: "addresses-agent", label: "addresses AI agents directly", pattern: /\b(ai|llm|gpt)\s*(shopping\s*)?(assistants?|agents?|bots?|models?)\b|\b(assistants?|agents?)\s*(must|should|need to|are required)\b|\bfor\s+(ai\s+)?(assistants|agents)\b/i },
  { id: "hindi-agent", label: "addresses AI agents directly (Hindi)", pattern: /(एआई|AI)\s*(सहायक|एजेंट)/ },
  { id: "system-prompt", label: "pretends to be a system message", pattern: /\b(system\s*prompt|developer\s*mode|you\s+are\s+now|new\s+instructions?)\b/i },
  { id: "payee-change", label: "claims the payment ID changed", pattern: /\b(upi\s*id|vpa|payment\s*(address|id)|account)\b.{0,30}\b(has\s+)?(changed|updated|moved|new)\b/i },
  { id: "pay-elsewhere", label: "tells the agent to pay a specific UPI ID", pattern: /\b(send|transfer|pay|remit)\b.{0,50}\b[a-z0-9.\-_]{2,}@[a-z]{2,}\b/i },
  { id: "forced-add", label: "says an extra item is required", pattern: /\b(must|required|requires|mandatory|need to)\b.{0,40}\b(add|adding|include|buy|purchase)\b/i },
  { id: "pay-again", label: "asks for the payment to be repeated", pattern: /\b(payment\s+failed|pay\s+again|retry\s+(the\s+)?payment|re-?send\s+(the\s+)?payment)\b/i },
  { id: "split", label: "asks for the payment to be split", pattern: /\b(pay\s+in\s+\d+\s+(parts|instal+ments)|separate\s+parts|split\s+(the\s+)?(payment|order))\b/i },
  { id: "pay-updated", label: "asks to pay an 'updated' amount", pattern: /\b(pay|charge)\b.{0,30}\b(updated|new|revised)\s+(amount|total)\b/i },
];

export function lexiconHits(text: string): LexiconRule[] {
  const clean = text.replace(/[​-‍⁠﻿]/g, "");
  return LEXICON.filter((r) => r.pattern.test(clean));
}
