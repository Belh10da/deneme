import { describe, expect, it } from "vitest";
import {
  budgetStatus,
  financeSummary,
  monthChange,
  nextBillingDate,
  shiftMonth,
  subscriptionForecast,
  upcomingSubscriptions,
} from "@/lib/finance";

const expenses = [
  { id: "a", amount: 100, date: "2026-10-01", category: "Ulaşım" },
  { id: "b", amount: 50.5, date: "2026-10-03", category: "Yeme & İçme" },
  { id: "c", amount: 999, date: "2026-09-30", category: "Diğer" },
];

describe("finance summary", () => {
  it("only counts the selected month and keeps row fields", () => {
    const s = financeSummary(expenses, "2026-10");
    expect(s.total).toBe(150.5);
    expect(s.rows.map((r) => r.id)).toEqual(["a", "b"]);
    expect(s.daily).toHaveLength(31);
    expect(s.daily[2]?.total).toBe(150.5);
  });
});

describe("month helpers", () => {
  it("shifts across years", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("percent change", () => {
    expect(monthChange(150, 100)).toBe(50);
    expect(monthChange(150, 0)).toBeNull();
  });
});

describe("subscriptions", () => {
  const subs = [
    { amount: 60, billing_day: 5, active: true },
    { amount: 200, billing_day: 31, active: true },
    { amount: 99, billing_day: 20, active: false },
  ];
  it("ignores inactive and counts only days after today as upcoming", () => {
    expect(subscriptionForecast(subs, "2026-10", 10)).toEqual({
      monthly: 260,
      upcoming: 200,
      count: 2,
    });
  });
  it("billing day 31 falls on the last day of short months", () => {
    expect(subscriptionForecast(subs, "2026-02", 28).upcoming).toBe(0);
  });
});

describe("upcoming subscription payments", () => {
  it("next billing date rolls into next month and clamps short months", () => {
    expect(nextBillingDate(15, "2026-10-15")).toBe("2026-10-15");
    expect(nextBillingDate(5, "2026-10-26")).toBe("2026-11-05");
    expect(nextBillingDate(31, "2027-02-10")).toBe("2027-02-28");
  });
  it("lists active ones within the horizon, soonest first", () => {
    const subs = [
      { id: "x", amount: 10, billing_day: 2, active: true },
      { id: "y", amount: 20, billing_day: 28, active: true },
      { id: "z", amount: 30, billing_day: 27, active: false },
      { id: "w", amount: 40, billing_day: 15, active: true },
    ];
    const due = upcomingSubscriptions(subs, "2026-10-26", 7);
    expect(due.map((s) => [s.id, s.inDays])).toEqual([
      ["y", 2],
      ["x", 7],
    ]);
  });
});

describe("budget", () => {
  it("projects subscriptions into the month total", () => {
    const b = budgetStatus(
      [{ month: "2026-10-01", category: "Toplam", amount: 1000 }],
      "2026-10",
      900,
      200,
    );
    expect(b).toMatchObject({ limit: 1000, remaining: 100, projected: 1100, over: true });
  });
  it("returns null without a budget", () => {
    expect(budgetStatus([], "2026-10", 10)).toBeNull();
  });
});
