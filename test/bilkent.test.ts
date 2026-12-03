import { describe, expect, it } from "vitest";
import {
  currentSemester,
  decodeEntities,
  findConflicts,
  parseBilkentFeed,
  parseDepartments,
  parseOfferings,
  parseSchedule,
  parseSections,
  semesterLabel,
  shiftSemester,
} from "@/lib/bilkent";

// Trimmed snippets of the real STARS / WordPress markup (October 2026).
const departments = `<table id='ccTable'><tbody>
  <tr id='POLS'><td>POLS</td><td>Political Science and Public Administration</td><td>Faculty of Economics, Administrative, and Social Sciences</td><td><a href='offerings.php?COURSE_CODE=POLS&SEMESTER=20261'>Show Offerings</a></td></tr>
</tbody></table>`;

const offerings = `<table id='courses'><tbody class='scrollingContent'>
  <tr id='POLS 101' title='Politics I: What is it?''>
    <td>POLS 101</td><td>Politics I: What is it?</td><td width=30>0</td><td width=30>3</td><td width=30>0</td><td width=30>0</td>
    <td width=30>0</td><td width=30>3</td><td width=30>5</td><td align=center><a href="javascript:openDescPage('POLS 101')"><img src='x.gif'></a></td>
  </tr></tbody></table>`;

const sections = `<table id='sections'><tbody>
  <tr id='POLS 101-001'><td>POLS 101-001</td><td><span><div>James Alexander</div><div><a href="javascript:openCoursesPage('6727')"><img src='c.gif'></a></div></span></td>
  <td align='center'>60 Mand. or Elect.</td><td align='center'>60</td><td align='center'>21</td><td align='center'>36</td><td align='center'>57</td><td align='center'>3 Mand. or Elect.</td><td align='center'>3</td><td><a href="#"><img src=s.gif></a></td></tr>
</tbody></table>`;

const free = `<td style='background-color:white'>&nbsp;</td>`;
const busy = (room: string) => `<td style='color:white' class='cl_ders_DY'>${room}</td>`;
const row = (time: string, cells: string[]) =>
  `<tr><td align='right'><b>${time}</b></td>${cells.join("")}</tr>`;
const schedule = `<table id='schedule'><thead><tr><td></td><td>Mon</td><td>Tue</td><td>Wed</td><td>Thu</td><td>Fri</td><td>Sat</td><td>Sun</td></tr></thead><tbody>
  ${row("10:30 11:20", [free, free, free, busy("A-125<br>(S)"), free, free, free])}
  ${row("11:30 12:20", [free, free, free, busy("A-125"), free, free, free])}
  ${row("15:30 16:20", [busy("A-125"), free, free, free, free, free, free])}
  ${row("16:30 17:20", [busy("A-125"), free, free, free, free, free, free])}
</tbody></table>`;

describe("STARS parsers", () => {
  it("departments", () => {
    expect(parseDepartments(departments)).toEqual([
      {
        code: "POLS",
        name: "Political Science and Public Administration",
        faculty: "Faculty of Economics, Administrative, and Social Sciences",
      },
    ]);
  });
  it("offerings with credits and ECTS", () => {
    expect(parseOfferings(offerings)).toEqual([
      { code: "POLS 101", name: "Politics I: What is it?", credits: 3, ects: 5 },
    ]);
  });
  it("sections with instructor and quotas", () => {
    expect(parseSections(sections)).toEqual([
      {
        section: "POLS 101-001",
        instructor: "James Alexander",
        quota: 60,
        enrolled: 57,
        available: 3,
      },
    ]);
  });
  it("merges consecutive hours into blocks, Monday first", () => {
    expect(parseSchedule(schedule)).toEqual([
      { weekday: 0, start: "15:30", end: "17:20", room: "A-125" },
      { weekday: 3, start: "10:30", end: "12:20", room: "A-125" },
    ]);
  });
});

describe("Bilkent feed", () => {
  it("decodes entities and keeps only bilkent.edu.tr links", () => {
    const xml = `<rss><channel><item><title>Quotas for 2026&#8211;2027</title><link>https://w3.bilkent.edu.tr/bilkent/x/</link><pubDate>Wed, 30 Sep 2026 09:11:19 +0000</pubDate><category><![CDATA[Announcements]]></category></item>
      <item><title>Phish</title><link>https://evil.example/bilkent.edu.tr/</link></item></channel></rss>`;
    const posts = parseBilkentFeed(xml);
    expect(posts[0]).toEqual({
      title: "Quotas for 2026–2027",
      link: "https://w3.bilkent.edu.tr/bilkent/x/",
      date: "Wed, 30 Sep 2026 09:11:19 +0000",
      category: "Announcements",
    });
    expect(posts[1]?.link).toBe("");
  });
  it("entities", () => {
    expect(decodeEntities("A &amp; B &#8220;x&#8221; &#x2013;")).toBe("A & B “x” –");
  });
});

describe("semesters", () => {
  it("current semester by month", () => {
    expect(currentSemester("2026-10-26")).toBe("20261");
    expect(currentSemester("2027-03-01")).toBe("20262");
    expect(currentSemester("2027-07-01")).toBe("20263");
  });
  it("shift and label", () => {
    expect(shiftSemester("20263", 1)).toBe("20271");
    expect(shiftSemester("20261", -1)).toBe("20253");
    expect(semesterLabel("20262")).toBe("2026-2027 Bahar");
  });
});

describe("schedule conflicts", () => {
  it("detects overlapping sessions on the same day only", () => {
    const sessions = [
      { id: "a", weekday: 3, start_time: "11:30:00", end_time: "13:20:00" },
      { id: "b", weekday: 3, start_time: "12:30:00", end_time: "13:20:00" },
      { id: "c", weekday: 2, start_time: "10:30:00", end_time: "12:20:00" },
    ];
    expect(
      findConflicts([{ weekday: 3, start: "10:30", end: "12:20", room: "" }], sessions).map(
        (s) => s.id,
      ),
    ).toEqual(["a"]);
  });
});
