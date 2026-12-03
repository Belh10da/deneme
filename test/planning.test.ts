import { describe, expect, it } from "vitest";
import { nextDue, weekRange } from "@/lib/planning";
import { relevantBilkentPosts } from "@/lib/bilkent";
import { parseReview, reviewContent } from "@/components/WeeklyReview";

describe("recurring todos", () => {
  it("daily continues from today when ticked late", () => {
    expect(nextDue("2026-10-20", "daily", "2026-10-27")).toBe("2026-10-28");
    expect(nextDue("2026-10-30", "daily", "2026-10-27")).toBe("2026-10-31"); // ticked early
  });
  it("weekdays skip the weekend", () => {
    expect(nextDue("2026-10-30", "weekdays", "2026-10-30")).toBe("2026-11-02"); // Fri → Mon
  });
  it("weekly keeps the same weekday", () => {
    expect(nextDue("2026-10-26", "weekly", "2026-10-27")).toBe("2026-11-02"); // Mon → next Mon
    expect(nextDue("2026-10-12", "weekly", "2026-10-27")).toBe("2026-11-02"); // missed weeks
  });
  it("monthly clamps to short months and keeps the original day", () => {
    expect(nextDue("2027-01-31", "monthly", "2027-01-31")).toBe("2027-02-28");
    expect(nextDue("2027-01-31", "monthly", "2027-03-01")).toBe("2027-03-31");
  });
  it("no repeat", () => {
    expect(nextDue("2026-10-27", "none", "2026-10-27")).toBeNull();
  });
});

describe("week range", () => {
  it("Monday to Sunday", () => {
    expect(weekRange("2026-10-27")).toEqual({ start: "2026-10-26", end: "2026-11-01" });
    expect(weekRange("2026-11-01")).toEqual({ start: "2026-10-26", end: "2026-11-01" });
  });
});

describe("dashboard Bilkent posts", () => {
  const now = Date.parse("2026-10-27T12:00:00Z");
  const posts = {
    announcements: [
      {
        title: "Quota info",
        link: "",
        date: "Wed, 30 Sep 2026 09:11:19 +0000",
        category: "Announcements",
      },
      {
        title: "Old newsletter",
        link: "",
        date: "Wed, 25 Oct 2023 13:50:14 +0000",
        category: "Announcements",
      },
    ],
    events: [
      { title: "MATH Seminar: Curves", link: "", date: null, category: "Activities" },
      { title: "POLS Seminar: Elections", link: "", date: null, category: "Activities" },
    ],
  };
  it("own department first, then recent announcements, then other events", () => {
    const out = relevantBilkentPosts(posts, ["POLS 101", "ECON 102"], 5, now);
    expect(out.map((p) => [p.title, p.kind, p.mine])).toEqual([
      ["POLS Seminar: Elections", "event", true],
      ["Quota info", "announcement", false],
      ["MATH Seminar: Curves", "event", false],
    ]);
  });
});

describe("weekly review note", () => {
  it("round-trips through the note text", () => {
    const text = reviewContent("Çok okudum", "Uyku", ["POLS ödevi", "", "Fransızca 3 saat"]);
    expect(parseReview(text)).toEqual({
      good: "Çok okudum",
      hard: "Uyku",
      priorities: ["POLS ödevi", "Fransızca 3 saat", ""],
    });
  });
});
