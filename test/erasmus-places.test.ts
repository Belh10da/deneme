import { describe, expect, it } from "vitest";
import {
  ERASMUS_ITEMS,
  ERASMUS_PHASES,
  nextSteps,
  normalizeDone,
  phaseProgress,
} from "@/lib/erasmus-checklist";
import { PARIS_SUGGESTIONS, PLACE_CATEGORIES, missingSuggestions } from "@/lib/places";

describe("Erasmus checklist", () => {
  it("ids are unique and every phase has steps", () => {
    expect(new Set(ERASMUS_ITEMS.map((i) => i.id)).size).toBe(ERASMUS_ITEMS.length);
    for (const p of ERASMUS_PHASES) expect(ERASMUS_ITEMS.some((i) => i.phase === p.id)).toBe(true);
  });
  it("keeps Bilkent's official order for the grant and the return", () => {
    const ids = ERASMUS_ITEMS.map((i) => i.id);
    expect(ids.indexOf("euro-account")).toBeLessThan(ids.indexOf("grant-agreement"));
    expect(ids.indexOf("entry-exit")).toBeLessThan(ids.indexOf("participant-report"));
  });
  it("saved ticks: unknown ids and duplicates dropped; progress per phase", () => {
    const done = normalizeDone(["passport", "passport", "nope", 4, "vls-ts"]);
    expect(done).toEqual(["passport", "vls-ts"]);
    const p = phaseProgress(done);
    expect(p.find((x) => x.id === "before")?.done).toBe(1);
    expect(p.find((x) => x.id === "paris")?.done).toBe(1);
    expect(normalizeDone(null)).toEqual([]);
    expect(nextSteps(["host-site"], 2).map((s) => s.id)).toEqual(["nomination", "orientation"]);
  });
});

describe("Paris places", () => {
  it("suggestions use known categories and are not added twice", () => {
    expect(PARIS_SUGGESTIONS.every((s) => PLACE_CATEGORIES.includes(s.category))).toBe(true);
    const left = missingSuggestions([{ name: " jardin du  luxembourg" }]);
    expect(left.some((s) => s.name === "Jardin du Luxembourg")).toBe(false);
    expect(left).toHaveLength(PARIS_SUGGESTIONS.length - 1);
  });
});
