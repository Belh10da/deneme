import { describe, expect, it } from "vitest";
import { atTime, buildBriefing, daysLeftInMonth, type BriefingInput } from "@/lib/briefing";
import {
  calendarEventTitle,
  parseAcademicCalendar,
  parseCafeteriaMenu,
} from "@/lib/bilkent-campus";
import { localDate, localHour, localTime, setTimeZoneSetting } from "@/lib/timezone";

// Trimmed real markup (November 2026).
const menuHtml = `
<div class="tab-pane" id="day-2026-11-02-tab-pane" role="tabpanel">
  <div class="card"><div class="card-header"><h5 class="mb-2"><i class="bi bi-fork-knife"></i> Tabildot Fiks Menü - Öğlen </h5>
    <div class="mt-2"><i class="bi bi-clock me-2"></i> 11:30 - 14:00 </div></div>
    <div class="meal-item bg-light"><div class="flex-grow-1"><div class="fw-bold text-dark fs-5 mb-1"> Süleymaniye Çorba </div></div></div>
    <div class="meal-item bg-light"><div class="flex-grow-1"><div class="fw-bold text-dark fs-5 mb-1"> Etli Taze Fasulye </div></div></div>
    <div class="meal-item-vegan bg-light"><div class="flex-grow-1"><div class="fw-bold text-dark fs-5 mb-1"> Fasulye Kavurma <span class="badge bg-success ms-2">Vegan</span> </div></div></div>
    <div class="nutrition-item"><span><i></i> Enerji (k.cal.) </span> <strong class="fs-5">1153</strong></div>
  </div>
  <div class="card"><div class="card-header"><h5><i class="bi bi-fork-knife"></i> Tabildot Seçmeli Menü </h5></div>
    <div class="meal-item bg-light"><div class="flex-grow-1"><div class="fw-bold text-dark fs-5 mb-1"> Karnabahar Çorba </div></div></div>
  </div>
</div>
<div class="tab-pane" id="day-2026-11-03-tab-pane"></div>`;

const calHtml = `
<table id="tablepress-65"><thead><tr><th class="column-1">Fall Semester</th><td></td></tr></thead><tbody>
<tr><td class="column-1">16 September 2026, Wednesday</td><td class="column-2">Classes begin</td></tr>
<tr><td class="column-1">22 September 2026, Tuesday (13:00)</td><td class="column-2">Course drop deadline</td></tr>
<tr><td class="column-1"><div class=tatil>29 October 2026, Thursday</div></td><td class="column-2"><div class=tatil>Republic Day holiday</div></td></tr>
<tr><td class="column-1">26 December 2026, Saturday - <br />10 January 2027, Sunday</td><td class="column-2">Final exams</td></tr>
<tr><td class="column-1">5 September 2026, Saturday (09:30)</td><td class="column-2">PAE Exam: 1st stage</td></tr>
</tbody></table>`;

describe("cafeteria menu", () => {
  it("reads meals per day with times, calories and vegan marks", () => {
    const days = parseCafeteriaMenu(menuHtml);
    expect(days.map((d) => d.date)).toEqual(["2026-11-02", "2026-11-03"]);
    const [lunch, choice] = days[0]!.meals;
    expect(lunch).toEqual({
      kind: "lunch",
      title: "Tabildot Fiks Menü - Öğlen",
      time: "11:30 - 14:00",
      kcal: 1153,
      items: [
        { name: "Süleymaniye Çorba", vegan: false },
        { name: "Etli Taze Fasulye", vegan: false },
        { name: "Fasulye Kavurma", vegan: true },
      ],
    });
    expect(choice?.kind).toBe("choice");
    expect(days[1]!.meals).toEqual([]);
  });
});

describe("academic calendar", () => {
  const cal = parseAcademicCalendar(calHtml);
  it("parses dates, ranges, times, holidays and Turkish titles", () => {
    expect(cal.map((e) => [e.start, e.end, e.time, e.kind, e.titleTr, e.important])).toEqual([
      ["2026-09-16", null, null, "term", "Dersler başlıyor", true],
      ["2026-09-22", null, "13:00", "deadline", "Ders bırakma son günü", true],
      ["2026-10-29", null, null, "holiday", "Cumhuriyet Bayramı", true],
      ["2026-12-26", "2027-01-10", null, "exam", "Final sınavları", true],
      ["2026-09-05", null, "09:30", "exam", "PAE Exam: 1st stage", false],
    ]);
    expect(cal.every((e) => e.term === "Güz")).toBe(true);
  });
  it("event titles show the end of a range", () => {
    expect(calendarEventTitle(cal[3]!)).toBe("Bilkent: Final sınavları (→ 10 Oca)");
    expect(calendarEventTitle(cal[2]!)).toBe("Bilkent: Cumhuriyet Bayramı");
  });
});

describe("time zone", () => {
  it("the same moment is a different day in Istanbul and Paris", () => {
    const t = new Date("2026-11-01T22:30:00Z"); // 01:30 in Istanbul, 23:30 in Paris
    expect(localDate(t, "Europe/Istanbul")).toBe("2026-11-02");
    expect(localDate(t, "Europe/Paris")).toBe("2026-11-01");
    expect(localTime(t, "Europe/Paris")).toBe("23:30");
    expect(localHour(t, "Europe/Istanbul")).toBe(1);
  });
  it("ignores unknown settings", () => {
    expect(setTimeZoneSetting("Mars/Olympus")).toBe(false);
  });
});

describe("morning briefing", () => {
  const base: BriefingInput = {
    nowTime: "09:00",
    holiday: null,
    classes: [],
    nextDeadline: null,
    todos: { open: 0, high: 0 },
    weather: null,
    budget: null,
    subscriptions: [],
    lunch: null,
    parisInDays: null,
    money: (n) => `${n} ₺`,
  };
  it("next class, deadline, todos, rain, budget and lunch", () => {
    const out = buildBriefing({
      ...base,
      classes: [
        { code: "ECON 101", start: "13:30", end: "15:20", room: "V-04" },
        { code: "POLS 101", start: "10:30", end: "12:20", room: "A-125" },
      ],
      nextDeadline: { title: "POLS 101 Midterm", kind: "exam", inDays: 3 },
      todos: { open: 4, high: 1 },
      weather: { code: 61, max: 12 },
      budget: { remaining: 600, daysLeft: 30 },
      subscriptions: [
        { title: "Spotify", inDays: 1 },
        { title: "Netflix", inDays: 5 },
      ],
      lunch: ["Etli Taze Fasulye", "Fasulye Kavurma"],
    });
    expect(out).toEqual([
      "Bugün 2 dersin var; ilki 10:30'da POLS 101 (A-125).",
      "POLS 101 Midterm 3 gün sonra.",
      "Bugün için 4 görevin var, 1 tanesi öncelikli.",
      "Yağmur bekleniyor, şemsiyeni al.",
      "Bu ay bütçende 600 ₺ kaldı; ay sonuna kadar günde yaklaşık 20 ₺ harcayabilirsin.",
      "Spotify yarın çekilecek.",
      "Yemekhanede öğlen Etli Taze Fasulye ve Fasulye Kavurma var.",
    ]);
  });
  it("in class now / holiday / done for the day", () => {
    const classes = [{ code: "POLS 101", start: "10:30", end: "12:20", room: "A-125" }];
    expect(buildBriefing({ ...base, nowTime: "11:00", classes })[0]).toBe(
      "Şu an POLS 101 dersindesin (A-125), bugünün son dersi.",
    );
    expect(buildBriefing({ ...base, nowTime: "18:00", classes })[0]).toBe(
      "Bugünkü derslerin bitti.",
    );
    expect(
      buildBriefing({ ...base, holiday: "Cumhuriyet Bayramı", classes, lunch: ["X"] }),
    ).toEqual(["Bugün Cumhuriyet Bayramı, ders yok."]);
  });
  it("time suffix follows how the time is read", () => {
    expect(["08:30", "13:00", "09:20", "16:40", "11:15", "12:00", "17:00"].map(atTime)).toEqual([
      "08:30'da",
      "13:00'te",
      "09:20'de",
      "16:40'ta",
      "11:15'te",
      "12:00'de",
      "17:00'de",
    ]);
  });
  it("days left in the month counts today", () => {
    expect(daysLeftInMonth("2026-11-01")).toBe(30);
    expect(daysLeftInMonth("2026-02-28")).toBe(1);
  });
});
