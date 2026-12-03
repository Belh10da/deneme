import { describe, expect, it } from "vitest";
import { finishedOn, yearProgress } from "@/lib/yearstats";
import { pickRandom, quoteOfTheDay } from "@/lib/quotes";
import { eurToTry, formatMoney } from "@/lib/finance";

describe("yearly goal", () => {
  it("counts only this year, per month", () => {
    const p = yearProgress(
      ["2026-01-10", "2026-03-02", "2026-03-30", "2025-12-31", null],
      2026,
      "2026-10-28",
      null,
    );
    expect(p.count).toBe(3);
    expect(p.perMonth.slice(0, 3)).toEqual([1, 0, 2]);
    expect(p.expected).toBeNull();
  });
  it("pace against an evenly spread goal", () => {
    // 2 Jul is ~half way through the year: 24-book goal → ~12 expected
    const p = yearProgress(
      Array.from({ length: 10 }, () => "2026-05-01"),
      2026,
      "2026-07-02",
      24,
    );
    expect(p.expected).toBeCloseTo(12, 0);
    expect(p.diff).toBeLessThan(0);
  });
  it("finished date falls back to when the row was added for older rows", () => {
    expect(
      finishedOn({ status: "done", created_at: "2026-02-03T10:00:00Z", finished_at: null }, "done"),
    ).toBe("2026-02-03");
    expect(
      finishedOn(
        { status: "done", created_at: "2026-02-03T10:00:00Z", finished_at: "2026-05-05" },
        "done",
      ),
    ).toBe("2026-05-05");
    expect(
      finishedOn(
        { status: "reading", created_at: "2026-02-03T10:00:00Z", finished_at: null },
        "done",
      ),
    ).toBeNull();
  });
});

describe("quotes and random picks", () => {
  const quotes = [{ id: "c" }, { id: "a" }, { id: "b" }];
  it("quote of the day is stable within a day and changes the next day", () => {
    const today = quoteOfTheDay(quotes, "2026-10-28");
    expect(quoteOfTheDay([...quotes].reverse(), "2026-10-28")).toBe(today);
    expect(quoteOfTheDay(quotes, "2026-10-29")?.id).not.toBe(today?.id);
    expect(quoteOfTheDay([], "2026-10-28")).toBeNull();
  });
  it("never repeats the previous pick when there is a choice", () => {
    const items = ["x", "y"];
    for (let i = 0; i < 20; i++) expect(pickRandom(items, "x")).toBe("y");
    expect(pickRandom(["only"], "only")).toBe("only");
    expect(pickRandom([], null)).toBeNull();
  });
});

describe("euro", () => {
  it("converts with the day's rate and formats both currencies", () => {
    expect(eurToTry(25, 55.513)).toBe(1387.83);
    expect(formatMoney(25, "EUR")).toContain("€");
    expect(formatMoney(1387.83, "TRY")).toContain("₺");
  });
});
