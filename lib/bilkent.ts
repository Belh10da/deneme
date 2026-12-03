// Parsers for Bilkent's public pages (STARS offerings + WordPress RSS). Pure functions: safe to
// import from the browser and from server functions, and covered by tests with real page snippets.

export type Department = { code: string; name: string; faculty: string };
export type Offering = { code: string; name: string; credits: number; ects: number };
export type Section = {
  section: string;
  instructor: string;
  quota: number;
  enrolled: number;
  available: number;
};
export type ScheduleBlock = { weekday: number; start: string; end: string; room: string };
export type BilkentPost = { title: string; link: string; date: string | null; category: string };

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
export function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);
}
const text = (html: string) =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
const num = (s: string | undefined) => Number((s ?? "").match(/-?\d+(\.\d+)?/)?.[0] ?? 0);

/** Table rows that carry an id='…' (STARS uses the course / section code as the row id). */
function idRows(html: string) {
  return [...html.matchAll(/<tr[^>]*\bid='([^']+)'[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => ({
    id: m[1]!.trim(),
    cells: [...m[2]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]!)),
  }));
}

export function parseDepartments(html: string): Department[] {
  return idRows(html)
    .filter((r) => /^[A-Z]{2,6}$/.test(r.id))
    .map((r) => ({ code: r.id, name: r.cells[1] ?? "", faculty: r.cells[2] ?? "" }));
}

export function parseOfferings(html: string): Offering[] {
  return idRows(html)
    .filter((r) => /^[A-Z]{2,6} \d{3}[A-Z]?$/.test(r.id))
    .map((r) => ({
      code: r.id,
      name: r.cells[1] ?? "",
      credits: num(r.cells[7]),
      ects: num(r.cells[8]),
    }));
}

export function parseSections(html: string): Section[] {
  return idRows(html)
    .filter((r) => /^[A-Z]{2,6} \d{3}[A-Z]?-\d+$/.test(r.id))
    .map((r) => ({
      section: r.id,
      instructor: r.cells[1] ?? "",
      quota: num(r.cells[3]),
      enrolled: num(r.cells[6]),
      available: num(r.cells[8]),
    }));
}

/** STARS weekly grid: one row per hour ("10:30 11:20"), one cell per day Mon..Sun; booked cells have class cl_ders_*. */
export function parseSchedule(html: string): ScheduleBlock[] {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? html;
  const slots: { weekday: number; row: number; start: string; end: string; room: string }[] = [];
  [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].forEach((tr, row) => {
    const cells = [...tr[1]!.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
    const time = text(cells[0]?.[2] ?? "").match(/(\d{2}:\d{2})\s+(\d{2}:\d{2})/);
    if (!time) return;
    cells.slice(1, 8).forEach((c, weekday) => {
      if (!/class='cl_ders/.test(c[1]!)) return;
      const room = text(c[2]!.split(/<br\s*\/?>/i)[0] ?? "");
      slots.push({ weekday, row, start: time[1]!, end: time[2]!, room });
    });
  });
  const blocks: (ScheduleBlock & { row: number })[] = [];
  for (const s of slots.sort((a, b) => a.weekday - b.weekday || a.row - b.row)) {
    const last = blocks[blocks.length - 1];
    if (last && last.weekday === s.weekday && last.row === s.row - 1 && last.room === s.room) {
      last.end = s.end;
      last.row = s.row;
    } else blocks.push({ ...s });
  }
  return blocks.map(({ weekday, start, end, room }) => ({ weekday, start, end, room }));
}

export function parseBilkentFeed(xml: string): BilkentPost[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map((m) => {
      const tag = (n: string) =>
        m[1]!.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? "";
      const clean = (s: string) => text(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
      const link = clean(tag("link"));
      return {
        title: clean(tag("title")),
        link: /^https:\/\/[\w.-]*bilkent\.edu\.tr\//.test(link) ? link : "",
        date: clean(tag("pubDate")) || null,
        category: clean(tag("category")),
      };
    })
    .filter((p) => p.title);
}

/**
 * Posts for the dashboard: events of the user's departments first (titles start with the
 * department code, e.g. "POLS Seminar: …"), then announcements from the last 60 days, then other events.
 */
export function relevantBilkentPosts(
  posts: { announcements: BilkentPost[]; events: BilkentPost[] },
  courseCodes: string[],
  limit: number,
  now = Date.now(),
) {
  const depts = new Set(
    courseCodes.map((c) => c.trim().split(/\s+/)[0]?.toUpperCase()).filter(Boolean),
  );
  const mine = (p: BilkentPost) => depts.has(p.title.match(/^([A-Z]{2,6})\b/)?.[1] ?? "");
  const recent = (p: BilkentPost) => {
    const t = Date.parse(p.date ?? "");
    return !Number.isNaN(t) && now - t < 60 * 86_400_000;
  };
  const ev = posts.events.map((p) => ({ ...p, kind: "event" as const, mine: mine(p) }));
  const ann = posts.announcements
    .filter(recent)
    .map((p) => ({ ...p, kind: "announcement" as const, mine: false }));
  return [...ev.filter((p) => p.mine), ...ann, ...ev.filter((p) => !p.mine)].slice(0, limit);
}

/** Existing class sessions that overlap any of the new blocks (same weekday, overlapping time). */
export function findConflicts<S extends { weekday: number; start_time: string; end_time: string }>(
  blocks: ScheduleBlock[],
  sessions: S[],
) {
  const t = (s: string) => s.slice(0, 5);
  return sessions.filter((s) =>
    blocks.some(
      (b) => b.weekday === s.weekday && b.start < t(s.end_time) && t(s.start_time) < b.end,
    ),
  );
}

/** STARS semester code: YYYY + 1 (Fall), 2 (Spring), 3 (Summer); YYYY is the academic year's first year. */
export function currentSemester(today: string) {
  const [y = 2026, m = 1] = today.split("-").map(Number);
  if (m >= 8) return `${y}1`;
  if (m <= 5) return `${y - 1}2`;
  return `${y - 1}3`;
}
export function shiftSemester(code: string, delta: number) {
  let y = Number(code.slice(0, 4)),
    t = Number(code.slice(4));
  for (let i = 0; i < Math.abs(delta); i++) {
    if (delta > 0) {
      t++;
      if (t > 3) {
        t = 1;
        y++;
      }
    } else {
      t--;
      if (t < 1) {
        t = 3;
        y--;
      }
    }
  }
  return `${y}${t}`;
}
export function semesterLabel(code: string) {
  const y = Number(code.slice(0, 4));
  const term = { "1": "Güz", "2": "Bahar", "3": "Yaz" }[code.slice(4)] ?? "";
  return `${y}-${y + 1} ${term}`;
}
