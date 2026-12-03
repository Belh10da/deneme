import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ExternalLink,
  GraduationCap,
  Megaphone,
  Presentation,
  RefreshCw,
  School,
  UtensilsCrossed,
} from "lucide-react";
import { CafeteriaMenu } from "@/components/CafeteriaMenu";
import { AcademicCalendar } from "@/components/AcademicCalendar";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Choice } from "@/components/ModuleUI";
import { COURSE_COLORS, insertReturning, listOptions, useTable } from "@/lib/db";
import { localDate } from "@/lib/dashboard";
import {
  currentSemester,
  findConflicts,
  semesterLabel,
  shiftSemester,
  type BilkentPost,
  type Offering,
  type Section,
} from "@/lib/bilkent";
import {
  getBilkentPosts,
  getDepartments,
  getOfferings,
  getSectionSchedule,
  getSections,
} from "@/lib/bilkent.functions";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/bilkent")({
  head: () =>
    pageMeta("Bilkent", "Açılan dersler, şube kontenjanları, duyurular ve kampüs etkinlikleri."),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("courses", "code", true)),
      context.queryClient.ensureQueryData(listOptions("class_sessions", "start_time", true)),
    ]),
  component: BilkentPage,
});

const SHORT_DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const DEPT_KEY = "hub:bilkent-dept";
const readDept = () => {
  try {
    return localStorage.getItem(DEPT_KEY);
  } catch {
    return null;
  }
};
const saveDept = (d: string) => {
  try {
    localStorage.setItem(DEPT_KEY, d);
  } catch {
    /* ignore */
  }
};

function BilkentPage() {
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const current = currentSemester(localDate(new Date()));
  const [semester, setSemester] = useState(current);
  const [dept, setDept] = useState(
    () => readDept() ?? courses[0]?.code.split(" ")[0]?.toUpperCase() ?? "POLS",
  );
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const depsFn = useServerFn(getDepartments);
  const offFn = useServerFn(getOfferings);
  const deps = useQuery({
    queryKey: ["bilkent", "departments"],
    queryFn: () => depsFn(),
    staleTime: 24 * 60 * 60_000,
  });
  const offerings = useQuery({
    queryKey: ["bilkent", "offerings", dept, semester],
    queryFn: () => offFn({ data: { dept, semester } }),
    staleTime: 30 * 60_000,
    retry: 1,
  });

  useEffect(() => saveDept(dept), [dept]);
  const myCodes = new Set(courses.map((c) => c.code.toUpperCase()));
  const q = search.trim().toLocaleLowerCase("tr");
  const list = (offerings.data ?? []).filter(
    (o) =>
      !q ||
      o.code.toLocaleLowerCase("tr").includes(q) ||
      o.name.toLocaleLowerCase("tr").includes(q),
  );
  const deptOptions = deps.data?.length
    ? deps.data.map((d) => ({ value: d.code, label: `${d.code} · ${d.name}` }))
    : [{ value: dept, label: dept }];

  return (
    <div className="max-w-6xl min-w-0">
      <PageHeader
        eyebrow="Bilkent Üniversitesi"
        title="Bilkent"
        action={<School className="h-8 w-8 text-chart-1" />}
      />
      <Tabs defaultValue="courses">
        <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap">
          <TabsTrigger value="courses">
            <GraduationCap className="mr-2 h-4 w-4" />
            Açılan dersler
          </TabsTrigger>
          <TabsTrigger value="announcements">
            <Megaphone className="mr-2 h-4 w-4" />
            Duyurular
          </TabsTrigger>
          <TabsTrigger value="events">
            <Presentation className="mr-2 h-4 w-4" />
            Etkinlikler
          </TabsTrigger>
          <TabsTrigger value="menu">
            <UtensilsCrossed className="mr-2 h-4 w-4" />
            Yemekhane
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarDays className="mr-2 h-4 w-4" />
            Akademik takvim
          </TabsTrigger>
        </TabsList>

        <TabsContent value="courses">
          <div className="mb-5 flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 text-sm sm:max-w-sm">
              Bölüm
              <div className="mt-2">
                <Choice
                  label="Bölüm"
                  value={dept}
                  options={deptOptions}
                  onChange={(d) => {
                    setDept(d);
                    setOpen(null);
                  }}
                  className="w-full"
                />
              </div>
            </label>
            <label className="text-sm">
              Dönem
              <div className="mt-2">
                <Choice
                  label="Dönem"
                  value={semester}
                  options={[-1, 0, 1].map((n) => {
                    const c = shiftSemester(current, n);
                    return { value: c, label: semesterLabel(c) };
                  })}
                  onChange={(s) => {
                    setSemester(s);
                    setOpen(null);
                  }}
                  className="w-44"
                />
              </div>
            </label>
            <Input
              aria-label="Ders ara"
              placeholder="Ders kodu veya adı"
              className="w-full sm:w-56"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button asChild variant="ghost" size="sm">
              <a
                href={`https://stars.bilkent.edu.tr/homepage/offerings.php?COURSE_CODE=${dept}&SEMESTER=${semester}`}
                target="_blank"
                rel="noreferrer"
              >
                STARS
                <ExternalLink className="ml-1 h-3 w-3" />
              </a>
            </Button>
          </div>

          {offerings.isLoading && (
            <p className="py-10 text-center text-sm text-muted-foreground" role="status">
              Bilkent'ten ders listesi alınıyor…
            </p>
          )}
          {offerings.isError && (
            <div className="py-10 text-center text-sm text-muted-foreground" role="alert">
              Ders listesi alınamadı.{" "}
              <Button size="sm" variant="ghost" onClick={() => offerings.refetch()}>
                <RefreshCw className="mr-1 h-3 w-3" />
                Tekrar dene
              </Button>
            </div>
          )}
          {offerings.isSuccess && !list.length && (
            <Empty>
              {offerings.data.length
                ? "Aramana uyan ders yok."
                : `${semesterLabel(semester)} döneminde ${dept} için açılan ders yok.`}
            </Empty>
          )}
          {offerings.isSuccess && list.length > 0 && (
            <p className="mb-2 text-xs text-muted-foreground">
              {list.length} ders · satıra tıklayınca şubeler, hocalar ve boş kontenjan görünür
            </p>
          )}

          <ul className="divide-y rounded-lg border">
            {list.map((o) => (
              <li key={o.code}>
                <button
                  className="flex w-full items-center gap-3 p-3 text-left hover:bg-accent/50"
                  aria-expanded={open === o.code}
                  onClick={() => setOpen(open === o.code ? null : o.code)}
                >
                  <span className="w-24 shrink-0 font-semibold tabular-nums">{o.code}</span>
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  {myCodes.has(o.code) && (
                    <span className="hidden rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary sm:inline">
                      Programında
                    </span>
                  )}
                  <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                    {o.credits} kr · {o.ects} ECTS
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open === o.code ? "rotate-180" : ""}`}
                  />
                </button>
                {open === o.code && <Sections offering={o} semester={semester} />}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Veriler Bilkent STARS'tan anlık okunur; kontenjanlar birkaç dakika gecikmeli olabilir.
            Kayıt işlemleri için STARS'ı kullan.
          </p>
        </TabsContent>

        <TabsContent value="announcements">
          <Posts kind="announcements" />
        </TabsContent>
        <TabsContent value="events">
          <Posts kind="events" />
        </TabsContent>
        <TabsContent value="menu">
          <CafeteriaMenu />
        </TabsContent>
        <TabsContent value="calendar">
          <AcademicCalendar />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Sections({ offering, semester }: { offering: Offering; semester: string }) {
  const secFn = useServerFn(getSections);
  const schedFn = useServerFn(getSectionSchedule);
  const qc = useQueryClient();
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const { data: sessions } = useSuspenseQuery(listOptions("class_sessions", "start_time", true));
  const sessT = useTable("class_sessions");
  const courseT = useTable("courses");
  const [busy, setBusy] = useState<string | null>(null);
  const sections = useQuery({
    queryKey: ["bilkent", "sections", offering.code, semester],
    queryFn: () => secFn({ data: { course: offering.code, semester } }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const existing = courses.find((c) => c.code.toUpperCase() === offering.code);

  async function add(s: Section) {
    setBusy(s.section);
    try {
      const blocks = await schedFn({ data: { section: s.section, semester } });
      if (!blocks.length) {
        toast.error("Bu şubenin ders saatleri STARS'ta henüz yok.");
        return;
      }
      let courseId = existing?.id;
      if (existing) {
        // Switching section: replace the course's old hours with this section's.
        for (const old of sessions.filter((x) => x.course_id === existing.id))
          await sessT.remove.mutateAsync(old.id);
        await courseT.update.mutateAsync({
          id: existing.id,
          instructor: s.instructor || existing.instructor,
          name: existing.name || offering.name,
        });
      } else {
        const color = COURSE_COLORS[courses.length % COURSE_COLORS.length] ?? "1";
        courseId = (
          await insertReturning("courses", {
            code: offering.code,
            name: offering.name,
            instructor: s.instructor || null,
            credits: offering.credits,
            color,
          })
        ).id;
      }
      for (const b of blocks)
        await insertReturning("class_sessions", {
          course_id: courseId!,
          weekday: b.weekday,
          start_time: b.start,
          end_time: b.end,
          room: b.room || null,
        });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["courses"] }),
        qc.invalidateQueries({ queryKey: ["class_sessions"] }),
      ]);
      const others = sessions.filter((x) => x.course_id !== existing?.id);
      const clashes = findConflicts(blocks, others);
      const byId = Object.fromEntries(courses.map((c) => [c.id, c.code]));
      const when = blocks
        .map((b) => `${SHORT_DAYS[b.weekday] ?? ""} ${b.start}–${b.end}`)
        .join(", ");
      toast.success(`${s.section} programına eklendi`, { description: when });
      if (clashes.length)
        toast.warning(
          `Çakışma: ${[...new Set(clashes.map((c) => byId[c.course_id] ?? "başka bir ders"))].join(", ")} ile aynı saatte`,
        );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eklenemedi");
    } finally {
      setBusy(null);
    }
  }

  if (sections.isLoading)
    return (
      <p className="px-3 pb-4 text-sm text-muted-foreground" role="status">
        Şubeler alınıyor…
      </p>
    );
  if (sections.isError)
    return (
      <p className="px-3 pb-4 text-sm text-muted-foreground" role="alert">
        Şubeler alınamadı.{" "}
        <Button size="sm" variant="ghost" onClick={() => sections.refetch()}>
          Tekrar dene
        </Button>
      </p>
    );
  if (!sections.data?.length)
    return <p className="px-3 pb-4 text-sm text-muted-foreground">Şube bilgisi yok.</p>;
  return (
    <div className="overflow-x-auto px-3 pb-4">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-2 font-medium">Şube</th>
            <th className="font-medium">Hoca</th>
            <th className="font-medium">Kayıtlı / Kontenjan</th>
            <th className="font-medium">Boş</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {sections.data.map((s) => (
            <tr key={s.section} className="border-t">
              <td className="py-2 tabular-nums">{s.section.split("-")[1]}</td>
              <td>{s.instructor || "—"}</td>
              <td className="tabular-nums">
                {s.enrolled} / {s.quota}
              </td>
              <td>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${s.available > 0 ? "bg-chart-2/15 text-chart-2" : "bg-secondary text-muted-foreground"}`}
                >
                  {s.available > 0 ? s.available : "Dolu"}
                </span>
              </td>
              <td className="text-right">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => add(s)}
                >
                  {busy === s.section ? (
                    "Ekleniyor…"
                  ) : existing ? (
                    <>
                      <Check className="mr-1 h-3 w-3" />
                      Bu şubeye geç
                    </>
                  ) : (
                    <>
                      <CalendarPlus className="mr-1 h-3 w-3" />
                      Programıma ekle
                    </>
                  )}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Posts({ kind }: { kind: "announcements" | "events" }) {
  const fn = useServerFn(getBilkentPosts);
  const posts = useQuery({
    queryKey: ["bilkent", "posts"],
    queryFn: () => fn(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const [q, setQ] = useState("");
  if (posts.isLoading)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground" role="status">
        Yükleniyor…
      </p>
    );
  if (posts.isError)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground" role="alert">
        Bilkent sitesine ulaşılamadı.{" "}
        <Button size="sm" variant="ghost" onClick={() => posts.refetch()}>
          Tekrar dene
        </Button>
      </p>
    );
  const needle = q.trim().toLocaleLowerCase("tr");
  const items: BilkentPost[] = (posts.data?.[kind] ?? []).filter(
    (p) => !needle || p.title.toLocaleLowerCase("tr").includes(needle),
  );
  return (
    <div>
      {kind === "events" && (
        <Input
          aria-label="Etkinlik ara"
          placeholder="Ara (ör. POLS, seminar, konser)"
          className="mb-4 max-w-sm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      {!items.length && (
        <Empty>{needle ? "Aramana uyan etkinlik yok." : "Şu an listelenecek bir şey yok."}</Empty>
      )}
      <ul className="divide-y">
        {items.map((p) => (
          <li key={p.link || p.title} className="py-3">
            {p.link ? (
              <a
                href={p.link}
                target="_blank"
                rel="noreferrer"
                className="group flex items-start gap-2 font-medium hover:text-primary"
              >
                <span className="min-w-0 break-words">{p.title}</span>
                <ExternalLink className="mt-1 h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100" />
              </a>
            ) : (
              <p className="font-medium">{p.title}</p>
            )}
            {p.date && !Number.isNaN(Date.parse(p.date)) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {format(new Date(p.date), "d MMMM yyyy", { locale: tr })}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Button asChild variant="ghost" size="sm" className="mt-3">
        <a
          href={
            kind === "announcements"
              ? "https://w3.bilkent.edu.tr/bilkent/announcements/"
              : "https://w3.bilkent.edu.tr/bilkent/"
          }
          target="_blank"
          rel="noreferrer"
        >
          {kind === "announcements" ? "Tüm duyurular" : "Bilkent ana sayfası"}
          <ExternalLink className="ml-1 h-3 w-3" />
        </a>
      </Button>
    </div>
  );
}
