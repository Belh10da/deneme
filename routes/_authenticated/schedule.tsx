import { pageMeta } from "@/lib/page-meta";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GpaPanel } from "@/components/GpaPanel";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { localDate, localTime } from "@/lib/timezone";
import { weekdayOf } from "@/lib/planning";
import { Plus, School, Trash2 } from "lucide-react";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COURSE_COLORS, WEEKDAYS, colorOf, hhmm, listOptions, useTable } from "@/lib/db";
import { BILKENT_SLOTS, LUNCH, blockTimes, currentSlot, gridRow, slotsOf } from "@/lib/schedule";

export const Route = createFileRoute("/_authenticated/schedule")({
  head: () =>
    pageMeta("Dersler", "Bilkent saatlerine göre haftalık ders programın ve not ortalaman (GPA)."),
  validateSearch: (search: Record<string, unknown>): { tab?: "gpa" } =>
    search["tab"] === "gpa" ? { tab: "gpa" } : {},
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("courses", "code", true)),
      context.queryClient.ensureQueryData(listOptions("class_sessions", "start_time", true)),
    ]),
  component: SchedulePage,
});

const sel = "h-9 rounded-md border border-input bg-transparent px-2 text-sm";

function SchedulePage() {
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const { data: sessions } = useSuspenseQuery(listOptions("class_sessions", "start_time", true));
  const courseT = useTable("courses");
  const sessT = useTable("class_sessions");
  const formRef = useRef<HTMLFormElement>(null);
  const { tab = "program" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const [c, setC] = useState({ code: "", name: "", instructor: "", color: "1" });
  const [s, setS] = useState({ course_id: "", weekday: 0, slot: 0, hours: 2, room: "" });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const byId = Object.fromEntries(courses.map((x) => [x.id, x]));

  const days = sessions.some((x) => x.weekday === 5) ? 6 : 5;
  const today = weekdayOf(localDate(now));
  const nowSlot = currentSlot(localTime(now));
  const placed = sessions
    .filter((x) => x.weekday < days)
    .map((x) => ({ x, slots: slotsOf(x.start_time, x.end_time) }))
    .filter((p) => p.slots.length);
  const offGrid = sessions.filter(
    (x) => x.weekday >= days || !slotsOf(x.start_time, x.end_time).length,
  );
  const busy = (day: number, slot: number) =>
    placed.filter((p) => p.x.weekday === day && p.slots.includes(slot));
  // Block lengths that stay on one side of lunch (a class doesn't run through the lunch break).
  const maxHours =
    (s.slot <= LUNCH.afterSlot ? LUNCH.afterSlot + 1 : BILKENT_SLOTS.length) - s.slot;
  const block = blockTimes(s.slot, Math.min(s.hours, maxHours));

  function pick(day: number, slot: number) {
    setS((v) => ({
      ...v,
      weekday: day,
      slot,
      hours: Math.min(
        v.hours,
        (slot <= LUNCH.afterSlot ? LUNCH.afterSlot + 1 : BILKENT_SLOTS.length) - slot,
      ),
    }));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        eyebrow="Bilkent"
        title="Dersler"
        action={
          tab === "program" && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/bilkent">
                <School />
                Açılan derslerden ekle
              </Link>
            </Button>
          )
        }
      />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: v === "gpa" ? { tab: "gpa" } : {}, replace: true })
        }
      >
        <TabsList className="mb-6">
          <TabsTrigger value="program">Haftalık program</TabsTrigger>
          <TabsTrigger value="gpa">Notlarım (GPA)</TabsTrigger>
        </TabsList>
        <TabsContent value="program">
          <div className="overflow-x-auto pb-2">
            <div
              className="grid min-w-[640px] gap-1"
              style={{
                gridTemplateColumns: `92px repeat(${days}, minmax(0, 1fr))`,
                gridTemplateRows: `auto repeat(${BILKENT_SLOTS.length + 1}, minmax(56px, auto))`,
              }}
              role="grid"
              aria-label="Haftalık ders programı"
            >
              <div />
              {WEEKDAYS.slice(0, days).map((d, i) => (
                <div
                  key={d}
                  className={`eyebrow pb-1 text-center ${i === today ? "text-primary" : ""}`}
                  style={{ gridColumn: i + 2, gridRow: 1 }}
                >
                  {d}
                </div>
              ))}

              {BILKENT_SLOTS.map((t, slot) => (
                <div
                  key={t.start}
                  className={`flex flex-col justify-center pr-2 text-right text-[11px] tabular-nums ${nowSlot === slot ? "font-semibold text-primary" : "text-muted-foreground"}`}
                  style={{ gridColumn: 1, gridRow: gridRow(slot) }}
                >
                  <span>{slot + 1}. ders</span>
                  <span>
                    {t.start}–{t.end}
                  </span>
                </div>
              ))}
              <div
                className={`flex items-center justify-end pr-2 text-[11px] ${nowSlot === "lunch" ? "font-semibold text-primary" : "text-muted-foreground"}`}
                style={{ gridColumn: 1, gridRow: gridRow(LUNCH.afterSlot) + 1 }}
              >
                Öğle arası
              </div>
              <div
                className="rounded-md bg-secondary/40 text-center text-[11px] leading-[28px] text-muted-foreground"
                style={{ gridColumn: `2 / span ${days}`, gridRow: gridRow(LUNCH.afterSlot) + 1 }}
              >
                {LUNCH.start}–{LUNCH.end}
              </div>

              {/* Empty cells: click to prefill the form with that day and hour. */}
              {Array.from({ length: days }, (_, day) =>
                BILKENT_SLOTS.map((_, slot) =>
                  busy(day, slot).length ? null : (
                    <button
                      key={`${day}-${slot}`}
                      type="button"
                      aria-label={`${WEEKDAYS[day]} ${slot + 1}. ders boş, ders saati ekle`}
                      onClick={() => pick(day, slot)}
                      className={`group rounded-md border border-dashed border-transparent hover:border-border ${day === today ? "bg-primary/[0.03]" : ""}`}
                      style={{ gridColumn: day + 2, gridRow: gridRow(slot) }}
                    >
                      <Plus className="mx-auto h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100" />
                    </button>
                  ),
                ),
              )}

              {placed.map(({ x, slots }) => {
                const course = byId[x.course_id];
                const first = slots[0]!,
                  last = slots[slots.length - 1]!;
                const clash = slots.some((sl) => busy(x.weekday, sl).length > 1);
                const live =
                  x.weekday === today && typeof nowSlot === "number" && slots.includes(nowSlot);
                return (
                  <div
                    key={x.id}
                    className={`group relative overflow-hidden rounded-lg bg-secondary p-2 pl-3 text-sm ${live ? "ring-2 ring-primary" : clash ? "ring-1 ring-destructive" : ""}`}
                    style={{
                      gridColumn: x.weekday + 2,
                      gridRow: `${gridRow(first)} / ${gridRow(last) + 1}`,
                    }}
                  >
                    <span className={`absolute inset-y-0 left-0 w-1 ${colorOf(course?.color)}`} />
                    <p className="font-semibold leading-tight">{course?.code ?? "?"}</p>
                    {course?.name && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">{course.name}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {hhmm(x.start_time)}–{hhmm(x.end_time)}
                      {x.room ? ` · ${x.room}` : ""}
                    </p>
                    {live && (
                      <p className="text-[10px] font-semibold uppercase text-primary">Şu an</p>
                    )}
                    {clash && <p className="text-[10px] text-destructive">Çakışma</p>}
                    <button
                      onClick={() => sessT.remove.mutate(x.id)}
                      className="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100"
                      aria-label={`${course?.code ?? "Ders"} saatini sil`}
                    >
                      <Trash2 className="h-3 w-3 text-muted-foreground" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          {offGrid.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Tabloya sığmayan {offGrid.length} ders saati var (hafta sonu ya da 08:30–17:20 dışı):{" "}
              {offGrid
                .map(
                  (x) =>
                    `${byId[x.course_id]?.code ?? "?"} ${WEEKDAYS[x.weekday]?.slice(0, 3)} ${hhmm(x.start_time)}`,
                )
                .join(", ")}
            </p>
          )}

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <form
              ref={formRef}
              className="panel space-y-3 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!s.course_id) return;
                sessT.insert.mutate({
                  course_id: s.course_id,
                  weekday: s.weekday,
                  start_time: block.start,
                  end_time: block.end,
                  room: s.room || null,
                });
              }}
            >
              <h2 className="font-semibold">Ders saati ekle</h2>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Ders"
                  className={sel}
                  value={s.course_id}
                  onChange={(e) => setS({ ...s, course_id: e.target.value })}
                >
                  <option value="">Ders seç</option>
                  {courses.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.code}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Gün"
                  className={sel}
                  value={s.weekday}
                  onChange={(e) => setS({ ...s, weekday: Number(e.target.value) })}
                >
                  {WEEKDAYS.slice(0, 6).map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Başlangıç"
                  className={sel}
                  value={s.slot}
                  onChange={(e) => {
                    const slot = Number(e.target.value);
                    setS({
                      ...s,
                      slot,
                      hours: Math.min(
                        s.hours,
                        (slot <= LUNCH.afterSlot ? LUNCH.afterSlot + 1 : BILKENT_SLOTS.length) -
                          slot,
                      ),
                    });
                  }}
                >
                  {BILKENT_SLOTS.map((t, i) => (
                    <option key={t.start} value={i}>
                      {i + 1}. ders · {t.start}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Süre"
                  className={sel}
                  value={Math.min(s.hours, maxHours)}
                  onChange={(e) => setS({ ...s, hours: Number(e.target.value) })}
                >
                  {Array.from({ length: maxHours }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1} saat
                    </option>
                  ))}
                </select>
                <Input
                  placeholder="Derslik (ör. A-125)"
                  value={s.room}
                  onChange={(e) => setS({ ...s, room: e.target.value })}
                />
                <p className="self-center text-sm tabular-nums text-muted-foreground">
                  {block.start}–{block.end}
                </p>
              </div>
              <Button type="submit" size="sm" disabled={!s.course_id}>
                Ekle
              </Button>
              {!courses.length && (
                <p className="text-xs text-muted-foreground">
                  Önce yandan bir ders ekle ya da Bilkent sayfasındaki açılan derslerden seç.
                </p>
              )}
            </form>

            <form
              className="panel space-y-3 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!c.code) return;
                courseT.insert.mutate(c, {
                  onSuccess: () => setC({ code: "", name: "", instructor: "", color: c.color }),
                });
              }}
            >
              <h2 className="font-semibold">Ders ekle</h2>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Kod (POLS 101)"
                  value={c.code}
                  onChange={(e) => setC({ ...c, code: e.target.value })}
                />
                <Input
                  placeholder="Ad"
                  value={c.name}
                  onChange={(e) => setC({ ...c, name: e.target.value })}
                />
                <Input
                  placeholder="Hoca"
                  value={c.instructor}
                  onChange={(e) => setC({ ...c, instructor: e.target.value })}
                />
                <div className="flex items-center gap-2">
                  {COURSE_COLORS.map((k) => (
                    <button
                      type="button"
                      key={k}
                      onClick={() => setC({ ...c, color: k })}
                      className={`h-6 w-6 rounded-full ${colorOf(k)} ${c.color === k ? "ring-2 ring-foreground ring-offset-2 ring-offset-card" : ""}`}
                      aria-label={`Renk ${k}`}
                    />
                  ))}
                </div>
              </div>
              <Button type="submit" size="sm">
                Ekle
              </Button>
              {courses.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {courses.map((x) => (
                    <span
                      key={x.id}
                      className="flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs"
                    >
                      <span className={`h-2 w-2 rounded-full ${colorOf(x.color)}`} />
                      {x.code}
                      <button
                        type="button"
                        onClick={() => courseT.remove.mutate(x.id)}
                        aria-label={`${x.code} dersini sil`}
                      >
                        <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </form>
          </div>
          {!courses.length && !sessions.length && (
            <div className="mt-6">
              <Empty>
                Program boş. Bilkent sayfasından açılan dersleri tek tıkla ekleyebilir ya da kendin
                girebilirsin.
              </Empty>
            </div>
          )}
        </TabsContent>
        <TabsContent value="gpa">
          <GpaPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
