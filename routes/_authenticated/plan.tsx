import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WEEKLY_SUMMARY_QUERIES, WeeklySummary } from "@/components/WeeklySummary";
import { CalendarMonth } from "@/components/CalendarMonth";
import { StudyPlanButton } from "@/components/StudyPlan";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ChevronLeft, ChevronRight, PartyPopper, Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Stat } from "@/components/ModuleUI";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TodoItem } from "@/components/TodoItem";
import { EVENT_KINDS, colorOf, listOptions, useTable } from "@/lib/db";
import { localDate } from "@/lib/dashboard";
import { addDaysIso } from "@/lib/planning";
import { buildWeek } from "@/lib/week-plan";
import { getAcademicCalendar } from "@/lib/bilkent.functions";
import { pageMeta } from "@/lib/page-meta";

type PlanTab = "plan" | "month" | "summary";
const PLAN_TABS: PlanTab[] = ["plan", "month", "summary"];

export const Route = createFileRoute("/_authenticated/plan")({
  head: () =>
    pageMeta(
      "Haftam",
      "Bu haftanın dersleri, sınavları ve görevleri; geçen haftanın çalışma ve harcama özeti.",
    ),
  validateSearch: (search: Record<string, unknown>): { tab?: PlanTab } => {
    const t = search["tab"] as PlanTab;
    return t !== "plan" && PLAN_TABS.includes(t) ? { tab: t } : {};
  },
  loader: ({ context }) =>
    Promise.all([
      ...[listOptions("class_sessions", "start_time", true), ...WEEKLY_SUMMARY_QUERIES].map((o) =>
        context.queryClient.ensureQueryData(o as never),
      ),
    ]),
  component: PlanPage,
});

const DAY_NAMES = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("tr-TR", { ...opts, timeZone: "UTC" });
const kindStyle: Record<string, string> = {
  exam: "border-destructive/50 bg-destructive/10",
  deadline: "border-primary/50 bg-primary/10",
  holiday: "border-chart-2/50 bg-chart-2/10",
  term: "border-chart-3/50 bg-chart-3/10",
};

function PlanPage() {
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const { data: sessions } = useSuspenseQuery(listOptions("class_sessions", "start_time", true));
  const { data: events } = useSuspenseQuery(listOptions("events", "date", true));
  const { data: todos } = useSuspenseQuery(listOptions("todos", "due_date", true));
  // Bilkent holidays remove that day's classes; the page works without them.
  const acalFn = useServerFn(getAcademicCalendar);
  const acal = useQuery({
    queryKey: ["bilkent", "academic-calendar"],
    queryFn: () => acalFn(),
    staleTime: 12 * 60 * 60_000,
    retry: 1,
  });
  const { insert } = useTable("todos");

  const today = localDate();
  const { tab = "plan" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [anchor, setAnchor] = useState(today);
  const [adding, setAdding] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const week = buildWeek({
    anyDayOfWeek: anchor,
    today,
    sessions,
    courses: Object.fromEntries(courses.map((c) => [c.id, { code: c.code, color: c.color }])),
    events,
    todos,
    calendar: acal.data ?? [],
  });
  const isThisWeek = today >= week.start && today <= week.end;

  function addTodo(date: string) {
    if (!title.trim()) return;
    insert.mutate(
      { title: title.trim(), due_date: date },
      {
        onSuccess: () => {
          setTitle("");
          setAdding(null);
        },
      },
    );
  }

  return (
    <div className="max-w-7xl min-w-0">
      <PageHeader
        eyebrow={
          tab === "summary"
            ? "Son 7 gün"
            : tab === "month"
              ? "Takvim ve sınavlar"
              : isThisWeek
                ? "Bu hafta"
                : "Hafta planı"
        }
        title="Haftam"
        action={
          tab === "plan" && (
            <div className="flex flex-wrap items-center gap-2">
              <StudyPlanButton events={events} today={today} />
              <Button
                variant="ghost"
                size="icon"
                aria-label="Önceki hafta"
                onClick={() => setAnchor(addDaysIso(anchor, -7))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-40 text-center text-sm font-medium">
                {fmt(week.start, { day: "numeric", month: "short" })} –{" "}
                {fmt(week.end, { day: "numeric", month: "short", year: "numeric" })}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Sonraki hafta"
                onClick={() => setAnchor(addDaysIso(anchor, 7))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              {!isThisWeek && (
                <Button variant="secondary" size="sm" onClick={() => setAnchor(today)}>
                  Bu hafta
                </Button>
              )}
            </div>
          )
        }
      />

      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: v === "plan" ? {} : { tab: v as PlanTab }, replace: true })
        }
      >
        <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap">
          <TabsTrigger value="plan">Hafta</TabsTrigger>
          <TabsTrigger value="month">Ay</TabsTrigger>
          <TabsTrigger value="summary">Geçen hafta nasıldı?</TabsTrigger>
        </TabsList>
        <TabsContent value="month">
          <CalendarMonth />
        </TabsContent>
        <TabsContent value="summary">
          <WeeklySummary today={today} />
        </TabsContent>
        <TabsContent value="plan">
          <div className="mb-6 grid grid-cols-2 gap-6 lg:grid-cols-4">
            <Stat
              label="Ders saati"
              value={week.summary.classHours}
              detail="50 dakikalık dersler"
            />
            <Stat label="Sınav & teslim" value={week.summary.deadlines} />
            <Stat
              label="Açık görev"
              value={week.summary.openTodos}
              detail={
                week.overdue.length ? `${week.overdue.length} tanesi geçen haftalardan` : undefined
              }
            />
            <Stat
              label="Tatil günü"
              value={week.summary.holidays}
              detail={week.summary.holidays ? "Bilkent akademik takvimi" : undefined}
            />
          </div>

          {week.overdue.length > 0 && (
            <section className="panel mb-6 border-l-4 border-l-destructive p-4">
              <p className="eyebrow mb-2">Gecikenler</p>
              <ul className="grid gap-2 md:grid-cols-2">
                {week.overdue.map((t) => (
                  <TodoItem key={t.id} t={t} />
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
            {week.days.map((d) => (
              <section
                key={d.date}
                className={`panel flex min-w-0 flex-col p-3 ${d.isToday ? "ring-2 ring-primary" : ""}`}
                aria-label={`${DAY_NAMES[d.weekday]} ${fmt(d.date, { day: "numeric", month: "long" })}`}
              >
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <p className={`text-sm font-semibold ${d.isToday ? "text-primary" : ""}`}>
                    {DAY_NAMES[d.weekday]}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.isToday ? "Bugün" : fmt(d.date, { day: "numeric", month: "short" })}
                  </p>
                </div>

                {d.holiday && (
                  <p className="mb-2 flex items-center gap-1.5 rounded-md bg-chart-2/15 px-2 py-1 text-xs text-chart-2">
                    <PartyPopper className="h-3 w-3" />
                    {d.holiday}
                  </p>
                )}

                <div className="space-y-1.5">
                  {d.classes.map((c) => (
                    <Link
                      key={c.id}
                      to="/schedule"
                      className="relative block overflow-hidden rounded-md bg-secondary px-2 py-1.5 pl-3 text-xs hover:bg-accent"
                    >
                      <span className={`absolute inset-y-0 left-0 w-1 ${colorOf(c.color)}`} />
                      <span className="font-semibold">{c.code}</span>
                      <span className="block text-muted-foreground">
                        {c.start}–{c.end}
                        {c.room ? ` · ${c.room}` : ""}
                      </span>
                    </Link>
                  ))}
                  {d.events.map((e) => (
                    <Link
                      key={e.id}
                      to="/plan"
                      search={{ tab: "month" }}
                      className={`block rounded-md border px-2 py-1.5 text-xs ${kindStyle[e.kind] ?? "border-border"}`}
                    >
                      <span className="font-medium">{e.title}</span>
                      <span className="block text-muted-foreground">
                        {EVENT_KINDS[e.kind] ?? "Etkinlik"}
                        {e.time ? ` · ${e.time.slice(0, 5)}` : ""}
                      </span>
                    </Link>
                  ))}
                </div>

                <ul className="mt-2 space-y-1.5 [&_li]:py-1.5 [&_li]:text-xs">
                  {d.todos.map((t) => (
                    <TodoItem key={t.id} t={t} />
                  ))}
                </ul>

                {!d.classes.length && !d.events.length && !d.todos.length && !d.holiday && (
                  <p className="py-2 text-xs text-muted-foreground">Boş gün</p>
                )}

                <div className="mt-auto pt-2">
                  {adding === d.date ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addTodo(d.date);
                      }}
                      className="flex gap-1"
                    >
                      <Input
                        autoFocus
                        aria-label={`${DAY_NAMES[d.weekday]} için görev`}
                        placeholder="Görev"
                        className="h-8 text-xs"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        onBlur={() => {
                          if (!title.trim()) setAdding(null);
                        }}
                      />
                      <Button size="sm" className="h-8 px-2" disabled={!title.trim()}>
                        Ekle
                      </Button>
                    </form>
                  ) : (
                    <button
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                      onClick={() => {
                        setAdding(d.date);
                        setTitle("");
                      }}
                    >
                      <Plus className="h-3 w-3" /> görev
                    </button>
                  )}
                </div>
              </section>
            ))}
          </div>
          {acal.isError && (
            <p className="mt-3 text-xs text-muted-foreground">
              Bilkent akademik takvimine ulaşılamadı; tatil günleri gösterilmiyor.
            </p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
