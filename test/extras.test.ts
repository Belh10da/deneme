import { describe, expect, it } from "vitest";
import { requiredTermGpa } from "@/lib/grades";
import { weeklySpending } from "@/lib/weekly";
import { toCsv } from "@/lib/export";

describe("required term GPA", () => {
  it("cumulative target with previous credits", () => {
    // (3.5 * 80 - 3.2 * 60) / 20 = 4.4 → impossible
    expect(requiredTermGpa(3.5, 3.2, 60, 20)).toEqual({ value: 4.4, status: "impossible" });
    // (3.3 * 80 - 3.2 * 60) / 20 = 3.6
    expect(requiredTermGpa(3.3, 3.2, 60, 20)).toEqual({ value: 3.6, status: "possible" });
  });
  it("rounds up so the target is really reached", () => {
    // no previous credits: the term GPA must equal the target
    expect(requiredTermGpa(3.33, 0, 0, 18)?.value).toBe(3.33);
    expect(requiredTermGpa(3.1, 3.0, 10, 3)?.value).toBe(3.44); // 3.4333 → 3.44
  });
  it("already reached and invalid input", () => {
    expect(requiredTermGpa(2.0, 3.5, 100, 15)?.status).toBe("done");
    expect(requiredTermGpa(3, 3, 10, 0)).toBeNull();
    expect(requiredTermGpa(5, 3, 10, 10)).toBeNull();
  });
});

describe("weekly spending", () => {
  const rows = [
    { amount: 100, date: "2026-10-26", category: "Ulaşım" },
    { amount: 250, date: "2026-10-20", category: "Yeme & İçme" },
    { amount: 50, date: "2026-10-21", category: "Ulaşım" },
    { amount: 999, date: "2026-10-19", category: "Diğer" }, // 7 days ago → previous week
    { amount: 10, date: "2026-10-27", category: "Diğer" }, // future → ignored
  ];
  it("splits last 7 days and the 7 before", () => {
    const s = weeklySpending(rows, "2026-10-26");
    expect(s).toMatchObject({
      total: 400,
      previous: 999,
      count: 3,
      top: { name: "Yeme & İçme", value: 250 },
    });
  });
  it("empty week", () => {
    expect(weeklySpending([], "2026-10-26")).toMatchObject({ total: 0, top: null });
  });
});

describe("csv", () => {
  it("uses ; and comma decimals, escapes and blocks formulas", () => {
    const csv = toCsv(
      ["A", "B"],
      [
        ["x;y", 12.5],
        ["=SUM(1)", null],
      ],
    );
    expect(csv).toBe('﻿A;B\r\n"x;y";12,5\r\n\'=SUM(1);');
  });
});
