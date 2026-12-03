import { describe, expect, it } from "vitest";
import { BOOK_LISTS, MOVIE_LISTS, bookKey, matches } from "@/lib/catalog";

describe("movie lists", () => {
  it("100 films each, valid unique IMDb ids, no film in both lists", () => {
    const all = MOVIE_LISTS.flatMap((l) => l.items.map((m) => m.id));
    for (const l of MOVIE_LISTS) expect(l.items).toHaveLength(100);
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((id) => /^tt\d{7,9}$/.test(id))).toBe(true);
  });
  it("years are plausible", () => {
    for (const l of MOVIE_LISTS)
      expect(l.items.every((m) => m.year >= 1920 && m.year <= 2026)).toBe(true);
  });
});

describe("book lists", () => {
  it("Turkish and world lists have 100 unique titles", () => {
    for (const l of BOOK_LISTS.filter((l) => l.id !== "politics")) {
      expect(l.items).toHaveLength(100);
      const keys = l.items.map((b) => bookKey(b.title) + bookKey(b.author));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("catalog search", () => {
  it("ignores case and Turkish diacritics", () => {
    expect(bookKey("Kürk Mantolu Madonna")).toBe("kurkmantolumadonna");
    expect(matches("kurk mantolu", "Kürk Mantolu Madonna")).toBe(true);
    expect(matches("SABAHATTIN", "Kürk Mantolu Madonna", "Sabahattin Ali")).toBe(true);
    expect(matches("1994", "Forrest Gump", 1994)).toBe(true);
    expect(matches("", "anything")).toBe(true);
    expect(matches("xyz", "Forrest Gump")).toBe(false);
  });
});
