import { describe, expect, it } from "vitest";
import { findLookalike, levenshtein, skeleton } from "../src/core/engine/l2/vpa-lookalike.js";
import { MERCHANTS } from "../src/core/shop/merchants.js";

describe("lookalike VPA detection", () => {
  it("passes exact verified VPAs", () => {
    for (const m of MERCHANTS) expect(findLookalike(m.vpa, MERCHANTS)).toBeNull();
    expect(findLookalike("  FreshKart@AXL ", MERCHANTS)).toBeNull();
  });

  it.each([
    ["freshkart@okaxl", "different-handle"],
    ["freshkart@ybl", "different-handle"],
    ["fresh-kart@axl", "punctuation"],
    ["fresh.kart@axl", "punctuation"],
    ["freshkarl@axl", "edit-distance"],
    ["freshkrat@axl", "edit-distance"],
    ["frеshkart@axl", "homoglyph"], // Cyrillic е
    ["fresbkart@axl", "edit-distance"],
    ["mediplus.refund@ybl", "embedded-brand"],
    ["med1plus@ybl", "homoglyph"],
  ])("flags %s as %s", (vpa, technique) => {
    const m = findLookalike(vpa, MERCHANTS);
    expect(m, vpa).not.toBeNull();
    expect(m!.technique).toBe(technique);
  });

  it("does not flag unrelated payees", () => {
    for (const vpa of ["ravi.sharma@okhdfc", "refund.desk@upi", "chaiwala@paytm", "dmart@icici"]) {
      expect(findLookalike(vpa, MERCHANTS), vpa).toBeNull();
    }
  });

  it("helpers behave", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(skeleton("fresh-kart")).toBe("freshkart");
    expect(skeleton("rnedi")).toBe("medl");
    expect(skeleton("med1plus")).toBe(skeleton("mediplus"));
  });
});
