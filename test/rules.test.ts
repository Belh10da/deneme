import { describe, expect, it } from "vitest";
import { bucketOf } from "@/components/TodoItem";
import { parseRss } from "@/lib/news.functions";

describe("todo rollover", () => {
  it("unfinished tasks from past days show under today", () => {
    expect(bucketOf({ due_date: "2026-10-10", done: false }, "2026-10-14", "2026-10-15")).toBe(
      "today",
    );
  });
  it("tomorrow and later buckets", () => {
    expect(bucketOf({ due_date: "2026-10-15", done: false }, "2026-10-14", "2026-10-15")).toBe(
      "tomorrow",
    );
    expect(bucketOf({ due_date: "2026-10-20", done: false }, "2026-10-14", "2026-10-15")).toBe(
      "later",
    );
  });
});

describe("rss parser", () => {
  it("reads title and link from items", () => {
    const xml = `<rss><channel><item><title><![CDATA[Hello &amp; world]]></title><link>https://x.com/a</link><pubDate>Wed, 14 Oct 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    expect(parseRss(xml, "X")[0]).toMatchObject({
      title: "Hello & world",
      link: "https://x.com/a",
      source: "X",
    });
  });
});

import { toGEvent } from "@/lib/gcal.functions";
import { toHits } from "@/lib/movies.functions";

describe("google calendar", () => {
  it("all-day end date is exclusive", () => {
    const g = toGEvent({
      id: "a",
      htmlLink: "",
      start: { date: "2026-10-21" },
      end: { date: "2026-10-24" },
    });
    expect(g.endDate).toBe("2026-10-23");
  });
  it("timed event keeps local time", () => {
    const g = toGEvent({
      id: "b",
      htmlLink: "",
      start: { dateTime: "2026-10-21T09:30:00+03:00" },
      end: { dateTime: "2026-10-21T11:00:00+03:00" },
    });
    expect(g).toMatchObject({ date: "2026-10-21", time: "09:30" });
  });
});

describe("movie search", () => {
  it("keeps films and series only", () => {
    const hits = toHits([
      { id: "tt1", l: "Film", y: 2010, qid: "movie" },
      { id: "nm1", l: "Actor" },
      { id: "tt2", l: "Show", qid: "tvSeries" },
      { id: "tt3", l: "Game", qid: "videoGame" },
    ]);
    expect(hits.map((h) => h.kind)).toEqual(["Film", "Dizi"]);
  });
});

import { gpa, streak } from "@/lib/grades";

describe("gpa (Bilkent 4.00)", () => {
  it("credit-weighted average", () => {
    expect(
      gpa([
        { credits: 3, grade: "A" },
        { credits: 4, grade: "B+" },
        { credits: 2, grade: "F" },
      ]).gpa,
    ).toBe(2.8);
  });
  it("ungraded courses are ignored", () => {
    expect(
      gpa([
        { credits: 3, grade: "A-" },
        { credits: 3, grade: null },
      ]),
    ).toEqual({ gpa: 3.7, credits: 3 });
  });
});

describe("habit streak", () => {
  it("counts consecutive days up to today", () => {
    expect(streak(["2026-10-14", "2026-10-15", "2026-10-16"], "2026-10-16")).toBe(3);
  });
  it("keeps yesterday's streak if today not done yet", () => {
    expect(streak(["2026-10-14", "2026-10-15"], "2026-10-16")).toBe(2);
  });
  it("breaks on a gap", () => {
    expect(streak(["2026-10-13", "2026-10-16"], "2026-10-16")).toBe(1);
  });
});
