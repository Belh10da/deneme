import { describe, expect, it } from "vitest";
import { academicWeek, daysLeft, greeting, istanbulDate, upcomingEvents } from "@/lib/dashboard";
import { displayName } from "@/lib/account";
import { parseRss } from "@/lib/news.functions";

describe("academic weeks", () => {
  it("12–18 October is week 5", () => {
    expect(academicWeek("2026-10-12")).toBe(5);
    expect(academicWeek("2026-10-18")).toBe(5);
  });
  it("next Monday starts week 6", () => expect(academicWeek("2026-10-19")).toBe(6));
});
describe("Istanbul greetings and countdowns", () => {
  it("greets in Istanbul morning and evening", () => {
    expect(greeting(new Date("2026-10-18T08:20:00Z"))).toBe("Günaydın");
    expect(greeting(new Date("2026-10-18T16:00:00Z"))).toBe("İyi akşamlar");
  });
  it("handles Istanbul midnight", () => {
    expect(istanbulDate(new Date("2026-10-18T22:00:00Z"))).toBe("2026-10-19");
    expect(daysLeft("2026-10-21", "2026-10-18")).toBe(3);
  });
  it("uses the chosen name", () => expect(displayName({ display_name: "Onur" })).toBe("Onur"));
  it("merges Google events once and orders dates", () => {
    const local = [
      {
        id: "a",
        title: "Sınav",
        date: "2026-10-21",
        time: null,
        kind: "exam",
        google_event_id: "g1",
      },
    ];
    const google = [
      { id: "g1", title: "Sınav", date: "2026-10-21", time: null, endDate: "2026-10-21" },
      { id: "g2", title: "Teslim", date: "2026-10-20", time: null, endDate: "2026-10-20" },
    ];
    expect(upcomingEvents(local, google, "2026-10-18").map((e) => e.title)).toEqual([
      "Teslim",
      "Sınav",
    ]);
  });
});
describe("news excerpts", () => {
  it("retains RSS excerpts without HTML", () =>
    expect(
      parseRss(
        "<rss><item><title>Research</title><link>https://example.com</link><description><![CDATA[<p>University &amp; science</p>]]></description></item></rss>",
        "BBC",
      )[0],
    ).toMatchObject({ summary: "University & science" }));
  it("decodes numeric entities in titles", () =>
    expect(
      parseRss(
        "<rss><item><title>Bahçeli&amp;#039;den &#8220;öneri&#8221; &#x2019;</title><link>https://x.com</link></item></rss>",
        "T24",
      )[0]?.title,
    ).toBe("Bahçeli'den “öneri” ’"));
  it("drops WordPress 'first published' footers", () =>
    expect(
      parseRss(
        "<rss><item><title>X</title><link>https://x.com</link><description>Aday oldu. Hedefini açıkladı. Feridun Sinirlioğlu adayı oldu yazısı ilk önce Serbestiyet adresinde yayınlanmıştır.</description></item></rss>",
        "Serbestiyet",
      )[0]?.summary,
    ).toBe("Aday oldu. Hedefini açıkladı."));
  it("reads RDF dates (dc:date)", () =>
    expect(
      parseRss(
        "<rdf><item><title>X</title><link>https://dw.com/a</link><dc:date>2026-10-28T12:16:33Z</dc:date></item></rdf>",
        "DW",
      )[0]?.date,
    ).toBe("2026-10-28T12:16:33Z"));
});
