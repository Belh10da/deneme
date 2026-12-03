import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  parseBilkentFeed,
  parseDepartments,
  parseOfferings,
  parseSchedule,
  parseSections,
} from "@/lib/bilkent";
import { parseAcademicCalendar, parseCafeteriaMenu } from "@/lib/bilkent-campus";

const STARS = "https://stars.bilkent.edu.tr/homepage";
const FEEDS = {
  announcements: "https://w3.bilkent.edu.tr/bilkent/category/announcements/feed/",
  events: "https://w3.bilkent.edu.tr/bilkent/feed/",
};

// Small in-memory cache so repeated page visits don't hit Bilkent's servers every time.
const cache = new Map<string, { at: number; body: string }>();
async function get(url: string, ttlMs: number) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.body;
  const res = await fetch(url, {
    headers: { "user-agent": "PersonalHub/1.0 (student dashboard)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Bilkent sunucusu yanıt vermedi (${res.status})`);
  const body = await res.text();
  if (cache.size > 300) cache.clear();
  cache.set(url, { at: Date.now(), body });
  return body;
}
const MIN = 60_000;

/** This week's cafeteria menu (the page lists about 8 days). */
export const getCafeteriaMenu = createServerFn({ method: "GET" }).handler(async () =>
  parseCafeteriaMenu(await get("https://kafemud.bilkent.edu.tr/monu_tr.html", 60 * MIN)),
);

/** The current academic year's calendar, all terms. */
export const getAcademicCalendar = createServerFn({ method: "GET" }).handler(async () =>
  parseAcademicCalendar(
    await get("https://w3.bilkent.edu.tr/bilkent/academic-calendar/", 12 * 60 * MIN),
  ),
);

const semester = z.string().regex(/^\d{4}[1-3]$/);
const deptCode = z.string().regex(/^[A-Z]{2,6}$/);

export const getBilkentPosts = createServerFn({ method: "GET" }).handler(async () => {
  const [ann, ev] = await Promise.allSettled([
    get(FEEDS.announcements, 30 * MIN),
    get(FEEDS.events, 30 * MIN),
  ]);
  if (ann.status === "rejected" && ev.status === "rejected")
    throw new Error("Bilkent duyuruları alınamadı");
  return {
    announcements: ann.status === "fulfilled" ? parseBilkentFeed(ann.value) : [],
    events:
      ev.status === "fulfilled"
        ? parseBilkentFeed(ev.value).filter((p) => p.category !== "oldposts")
        : [],
  };
});

export const getDepartments = createServerFn({ method: "GET" }).handler(async () =>
  parseDepartments(await get(`${STARS}/ajax/plainCourseCodes.php`, 24 * 60 * MIN)),
);

export const getOfferings = createServerFn({ method: "GET" })
  .inputValidator((input: { dept: string; semester: string }) =>
    z.object({ dept: deptCode, semester }).parse(input),
  )
  .handler(async ({ data }) =>
    parseOfferings(
      await get(
        `${STARS}/ajax/offerings.list.php?CRSCODES=${data.dept}&SEMESTER=${data.semester}`,
        60 * MIN,
      ),
    ),
  );

export const getSections = createServerFn({ method: "GET" })
  .inputValidator((input: { course: string; semester: string }) =>
    z.object({ course: z.string().regex(/^[A-Z]{2,6} \d{3}[A-Z]?$/), semester }).parse(input),
  )
  .handler(async ({ data }) =>
    // Quotas change during registration, so keep this one fresh.
    parseSections(
      await get(
        `${STARS}/ajax/course.sections.php?COURSE=${encodeURIComponent(data.course)}&SEMESTER=${data.semester}`,
        5 * MIN,
      ),
    ),
  );

export const getSectionSchedule = createServerFn({ method: "GET" })
  .inputValidator((input: { section: string; semester: string }) =>
    z.object({ section: z.string().regex(/^[A-Z]{2,6} \d{3}[A-Z]?-\d+$/), semester }).parse(input),
  )
  .handler(async ({ data }) =>
    parseSchedule(
      await get(
        `${STARS}/ajax/schedule.php?COURSE=${encodeURIComponent(data.section)}&SEMESTER=${data.semester}`,
        60 * MIN,
      ),
    ),
  );
