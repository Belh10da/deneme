import { describe, expect, it } from "vitest";
import { buildStudyPlan, newTasks, studyDays } from "@/lib/study-plan";
import { readFileSync } from "node:fs";
import { seedsToAdd } from "@/lib/erasmus-store";
import { isLocalHost, oauthError } from "@/lib/auth-helpers";
import { boardTasksToTodos } from "@/lib/board-tasks";
import { studyDates } from "@/lib/routines";
import { toneOf } from "@/lib/navigation";

describe("exam study plan", () => {
  // Mon 2 Nov 2026 → exam on Mon 9 Nov.
  const exam = { title: "POLS 101 Midterm", date: "2026-11-09" };
  it("study days stop the day before the exam and can skip weekends", () => {
    expect(studyDays("2026-11-02", exam.date, true)).toHaveLength(7);
    expect(studyDays("2026-11-02", exam.date, false)).toEqual([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
    ]);
    expect(studyDays("2026-11-09", exam.date, true)).toEqual([]);
  });
  it("topics are spread in order with a review day at the end", () => {
    const plan = buildStudyPlan({
      exam,
      topics: ["Hafta 1", "", "Hafta 2", " Hafta 3 "],
      start: "2026-11-02",
      weekends: false,
      reviewDay: true,
    });
    expect(plan).toEqual([
      { title: "POLS 101 Midterm · Hafta 1", due_date: "2026-11-02" },
      { title: "POLS 101 Midterm · Hafta 2", due_date: "2026-11-03" },
      { title: "POLS 101 Midterm · Hafta 3", due_date: "2026-11-04" },
      { title: "POLS 101 Midterm · genel tekrar", due_date: "2026-11-06" },
    ]);
  });
  it("more topics than days share days; no topics gives one session a day", () => {
    const many = buildStudyPlan({
      exam,
      topics: ["a", "b", "c", "d", "e"],
      start: "2026-11-07",
      weekends: true,
      reviewDay: false,
    });
    expect(many.map((t) => t.due_date)).toEqual([
      "2026-11-07",
      "2026-11-07",
      "2026-11-07",
      "2026-11-08",
      "2026-11-08",
    ]);
    const plain = buildStudyPlan({
      exam,
      topics: [],
      start: "2026-11-07",
      weekends: true,
      reviewDay: false,
    });
    expect(plain.map((t) => t.title)).toEqual([
      "POLS 101 Midterm · çalışma 1/2",
      "POLS 101 Midterm · çalışma 2/2",
    ]);
  });
  it("doesn't add what is already on the list", () => {
    const plan = [
      { title: "X · a", due_date: "2026-11-03" },
      { title: "X · b", due_date: "2026-11-04" },
    ];
    expect(newTasks(plan, [{ title: "x · A ", due_date: "2026-11-03" }])).toEqual([plan[1]]);
  });
});

describe("simplified menu", () => {
  it("merged pages keep their section colour; old pages are gone from the menu", () => {
    expect(toneOf("/schedule")).toBe("school");
    expect(toneOf("/library")).toBe("leisure");
    expect(toneOf("/plan")).toBe("daily");
    for (const old of ["/gpa", "/calendar", "/movies", "/books"])
      expect(toneOf(old)).toBe("account");
  });
  it("open board tasks become to-dos, finished ones are left out", () => {
    expect(
      boardTasksToTodos(
        [
          { title: "Vize randevusu", status: "todo", due_date: "2026-12-10", category: "Vize" },
          { title: "Ecla sözleşmesi", status: "doing", due_date: null, category: "Konaklama" },
          { title: "Bitti", status: "done", due_date: null, category: "Uçuş" },
        ],
        "2026-12-03",
      ),
    ).toEqual([
      { title: "Sciences Po · Vize: Vize randevusu", due_date: "2026-12-10" },
      { title: "Sciences Po · Konaklama: Ecla sözleşmesi", due_date: "2026-12-03" },
    ]);
  });
});

describe("Google sign-in", () => {
  it("knows the dev machine, where Lovable's broker does not exist", () => {
    expect(isLocalHost("localhost")).toBe(true);
    expect(isLocalHost("127.0.0.1")).toBe(true);
    expect(isLocalHost("my-hub.lovable.app")).toBe(false);
  });
  it("reads the failure reason from the return URL", () => {
    expect(oauthError("?error=access_denied&error_description=Provider+is+not+enabled", "")).toBe(
      "Provider is not enabled",
    );
    expect(oauthError("", "#error=server_error")).toBe("server_error");
    expect(oauthError("?tab=x", "#access_token=abc")).toBeNull();
  });
});

describe("Erasmus trips import", () => {
  const seeds = [
    { id: "berlin", name: "Berlin", stops: [{ city: "Berlin", nights: 3 }] },
    { id: "italya", name: "İtalya", stops: [] },
  ];
  it("drops artifact ids and skips trips already saved by name", () => {
    expect(seedsToAdd(seeds, new Set(["Berlin"]))).toEqual([{ name: "İtalya", stops: [] }]);
    expect(seedsToAdd(seeds, new Set())).toHaveLength(2);
  });
  it("the exported content is complete", () => {
    const c = JSON.parse(readFileSync("public/erasmus/content.json", "utf8"));
    expect(c.seedTrips).toHaveLength(4);
    expect(c.oneriler).toHaveLength(10);
    expect(c.guides).toHaveLength(36);
    expect(c.guides.every((g: { id: string; city: string }) => g.id && g.city)).toBe(true);
    expect(c.takvim.akademik.length).toBeGreaterThan(0);
    expect(c.fransizca.kategoriler.length).toBeGreaterThan(0);
    expect(c.butce.lines.length).toBeGreaterThan(0);
  });
});

describe("routines", () => {
  it("a study day needs 25 focus minutes in total", () => {
    expect(
      studyDates([
        { created_at: "2026-11-01T08:00:00Z", minutes: 15 },
        { created_at: "2026-11-01T09:00:00Z", minutes: 10 },
        { created_at: "2026-11-02T09:00:00Z", minutes: 20 },
      ]),
    ).toEqual(["2026-11-01"]);
  });
  it("Rutinler and Haftam keep the daily colour; old pages are gone from the menu", () => {
    expect(toneOf("/routines")).toBe("daily");
    expect(toneOf("/weekly")).toBe("account");
  });
});
