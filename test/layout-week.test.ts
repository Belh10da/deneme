import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  TODAY_CARDS,
  moveCard,
  normalizeLayout,
  toggleCard,
} from "@/lib/today-layout";
import { buildWeek, holidayOn } from "@/lib/week-plan";
import { toneOf } from "@/lib/navigation";

describe("section colours", () => {
  it("every page maps to its area; Paris and money differ within Planlar", () => {
    expect(toneOf("/today")).toBe("daily");
    expect(toneOf("/bilkent")).toBe("school");
    expect(toneOf("/notes/abc")).toBe("school");
    expect(toneOf("/sciences-po")).toBe("paris");
    expect(toneOf("/finance")).toBe("finance");
    expect(toneOf("/news")).toBe("leisure");
    expect(toneOf("/settings")).toBe("account");
    expect(toneOf("/nowhere")).toBe("account");
  });
});

describe("today layout", () => {
  it("defaults hide what the briefing already covers", () => {
    expect(normalizeLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(DEFAULT_LAYOUT.hidden).toEqual(["finance", "reading", "bilkent"]);
  });
  it("repairs saved layouts: unknown ids dropped, new cards inserted, duplicates removed", () => {
    const l = normalizeLayout({
      order: ["news", "ghost", "news", "classes"],
      hidden: ["weather", "nope"],
    });
    // The saved choice (news before classes) is kept; missing cards slot in around it.
    expect(l.order[0]).toBe("news");
    expect(l.order.indexOf("news")).toBeLessThan(l.order.indexOf("classes"));
    expect(new Set(l.order).size).toBe(TODAY_CARDS.length);
    expect(l.order).toContain("cafeteria");
    expect(l.hidden).toEqual(["weather"]);
  });
  it("move and toggle", () => {
    const l = moveCard(DEFAULT_LAYOUT, "upcoming", -1);
    expect(l.order.slice(0, 2)).toEqual(["upcoming", "classes"]);
    expect(moveCard(DEFAULT_LAYOUT, "classes", -1)).toBe(DEFAULT_LAYOUT); // already first
    expect(toggleCard(DEFAULT_LAYOUT, "finance").hidden).toEqual(["reading", "bilkent"]);
    expect(toggleCard(DEFAULT_LAYOUT, "news").hidden).toContain("news");
  });
});

describe("week plan", () => {
  const calendar = [
    {
      start: "2026-10-29",
      end: null,
      time: null,
      titleTr: "Cumhuriyet Bayramı",
      holiday: true,
      title: "Republic Day holiday",
    },
    {
      start: "2026-10-28",
      end: null,
      time: "12:30",
      titleTr: "Yarım gün tatil",
      holiday: true,
      title: "Half day holiday - no classes",
    },
    {
      start: "2026-12-31",
      end: null,
      time: null,
      titleTr: "Final sınavı yok",
      holiday: true,
      title: "No final exams",
    },
  ];
  it("full-day holidays only", () => {
    expect(holidayOn("2026-10-29", calendar)).toBe("Cumhuriyet Bayramı");
    expect(holidayOn("2026-10-28", calendar)).toBeNull();
    expect(holidayOn("2026-12-31", calendar)).toBeNull();
  });
  it("places classes, events and todos on their days; holidays drop classes", () => {
    const w = buildWeek({
      anyDayOfWeek: "2026-10-28",
      today: "2026-10-28",
      sessions: [
        {
          id: "s1",
          course_id: "c",
          weekday: 2,
          start_time: "10:30:00",
          end_time: "12:20:00",
          room: "A-125",
        },
        {
          id: "s2",
          course_id: "c",
          weekday: 3,
          start_time: "15:30",
          end_time: "17:20",
          room: null,
        },
      ],
      courses: { c: { code: "POLS 101", color: "1" } },
      events: [{ id: "e", title: "Midterm", date: "2026-10-30", time: "09:30", kind: "exam" }],
      todos: [
        { id: "t1", title: "Okuma", due_date: "2026-10-28", done: false, priority: 2 },
        { id: "t2", title: "Eski iş", due_date: "2026-10-20", done: false, priority: 2 },
      ],
      calendar,
    });
    expect([w.start, w.end]).toEqual(["2026-10-26", "2026-11-01"]);
    expect(w.days[2]!.classes.map((c) => c.code)).toEqual(["POLS 101"]);
    expect(w.days[3]!.holiday).toBe("Cumhuriyet Bayramı");
    expect(w.days[3]!.classes).toEqual([]);
    expect(w.days[4]!.events.map((e) => e.title)).toEqual(["Midterm"]);
    expect(w.days[2]!.isToday).toBe(true);
    expect(w.overdue.map((t) => t.id)).toEqual(["t2"]);
    expect(w.summary).toEqual({ classHours: 2, deadlines: 1, openTodos: 2, holidays: 1 });
  });
  it("other weeks don't show overdue tasks", () => {
    const w = buildWeek({
      anyDayOfWeek: "2026-11-09",
      today: "2026-10-28",
      sessions: [],
      courses: {},
      events: [],
      todos: [{ id: "x", title: "x", due_date: "2026-10-01", done: false, priority: 2 }],
      calendar: [],
    });
    expect(w.overdue).toEqual([]);
  });
});
