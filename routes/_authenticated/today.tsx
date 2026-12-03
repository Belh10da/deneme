import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { TodayLayoutEditor } from "@/components/TodayLayoutEditor";
import { normalizeLayout, type TodayCardId, type TodayLayout } from "@/lib/today-layout";
import { addMonths, format } from "date-fns";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { tr } from "date-fns/locale";
import { LayoutGrid } from "lucide-react";
import { WeatherIcon } from "@/components/WeatherIcon";
import { Empty } from "@/components/PageHeader";
import { EVENT_KINDS, colorOf, hhmm, isoDate, listOptions } from "@/lib/db";
import { localTime } from "@/lib/timezone";
import { weekdayOf } from "@/lib/planning";
import { TodoItem } from "@/components/TodoItem";
import { getWeather, weatherLabel } from "@/lib/weather.functions";
import { streak } from "@/lib/grades";
import { useTable } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NewsBriefCompact } from "@/components/NewsBrief";
import { accountOptions, displayName, parisDeparture, saveUserMeta } from "@/lib/account";
import { getAcademicCalendar, getBilkentPosts, getCafeteriaMenu } from "@/lib/bilkent.functions";
import { buildBriefing, daysLeftInMonth } from "@/lib/briefing";
import { CafeteriaToday } from "@/components/CafeteriaMenu";
import { relevantBilkentPosts } from "@/lib/bilkent";
import { quoteOfTheDay } from "@/lib/quotes";
import { academicWeek, daysLeft, greeting, localDate, upcomingEvents } from "@/lib/dashboard";
import { listGoogleEvents } from "@/lib/gcal.functions";
import { isDemo } from "@/lib/demo";
import { pageMeta } from "@/lib/page-meta";
import { ERASMUS_ITEMS, nextSteps, normalizeDone } from "@/lib/erasmus-checklist";
import {
  budgetStatus,
  financeSummary,
  money,
  subscriptionForecast,
  upcomingSubscriptions,
} from "@/lib/finance";

export const Route = createFileRoute("/_authenticated/today")({
  head: () =>
    pageMeta("Bugün", "Günlük programın, yaklaşan etkinliklerin, hava durumu ve haberlerin."),
  loader: ({ context }) =>
    Promise.all(
      [
        listOptions("courses", "code", true),
        listOptions("class_sessions", "start_time", true),
        listOptions("events", "date", true),
        listOptions("todos", "due_date", true),
        listOptions("movies"),
        listOptions("books"),
        listOptions("data_sources", "created_at", true),
        listOptions("habits", "created_at", true),
        listOptions("habit_logs", "date"),
        listOptions("study_sessions"),
        listOptions("finance_expenses", "date"),
        listOptions("finance_subscriptions", "billing_day", true),
        listOptions("finance_budgets", "month"),
        listOptions("french_goals"),
      ].map((o) => context.queryClient.ensureQueryData(o as never)),
    ),
  component: TodayPage,
});

/** Card heading; it is the link to the full page (no separate arrow icon). */
function CardTitle({
  to,
  lang,
  className = "",
  link = true,
  children,
}: {
  to: string;
  lang?: string | undefined;
  className?: string;
  /** false when the whole card is already a link. */
  link?: boolean;
  children: React.ReactNode;
}) {
  const cls = `text-sm font-semibold ${className}`;
  return link ? (
    <h2 className={cls} lang={lang}>
      <Link to={to} className="underline-offset-4 hover:underline">
        {children}
      </Link>
    </h2>
  ) : (
    <h2 className={cls} lang={lang}>
      {children}
    </h2>
  );
}

function Card({
  title,
  to,
  children,
  lang,
}: {
  title: string;
  to: string;
  children: React.ReactNode;
  lang?: string;
}) {
  return (
    <section className="panel p-5">
      <CardTitle to={to} lang={lang} className="mb-3">
        {title}
      </CardTitle>
      {children}
    </section>
  );
}

function TodayPage() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const today = localDate(now);
  const nowTime = localTime(now);
  const { user } = Route.useRouteContext();
  const account = useQuery(accountOptions);
  const name = displayName((account.data ?? user).user_metadata);
  const departure = parisDeparture((account.data ?? user).user_metadata);
  const bilkentFn = useServerFn(getBilkentPosts);
  const bilkent = useQuery({
    queryKey: ["bilkent", "posts"],
    queryFn: () => bilkentFn(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const listG = useServerFn(listGoogleEvents);
  const to = isoDate(addMonths(new Date(today + "T12:00:00"), 4));
  const google = useQuery({
    queryKey: ["gcal", today, to],
    queryFn: () => listG({ data: { from: today, to } }),
    staleTime: 5 * 60000,
    retry: 1,
    enabled: !isDemo(),
  });
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const { data: sessions } = useSuspenseQuery(listOptions("class_sessions", "start_time", true));
  const { data: events } = useSuspenseQuery(listOptions("events", "date", true));
  const { data: todos } = useSuspenseQuery(listOptions("todos", "due_date", true));
  const { data: movies } = useSuspenseQuery(listOptions("movies"));
  const { data: books } = useSuspenseQuery(listOptions("books"));
  const weatherFn = useServerFn(getWeather);
  const weather = useQuery({
    queryKey: ["weather"],
    queryFn: async () => {
      const result = await weatherFn();
      if (!result) throw new Error("Hava durumu alınamadı");
      return result;
    },
    staleTime: 30 * 60_000,
    retry: 1,
  });
  const { data: habits } = useSuspenseQuery(listOptions("habits", "created_at", true));
  const { data: logs } = useSuspenseQuery(listOptions("habit_logs", "date"));
  const { data: study } = useSuspenseQuery(listOptions("study_sessions"));
  const { data: expenses } = useSuspenseQuery(listOptions("finance_expenses", "date"));
  const { data: subs } = useSuspenseQuery(
    listOptions("finance_subscriptions", "billing_day", true),
  );
  const { data: budgets } = useSuspenseQuery(listOptions("finance_budgets", "month"));
  const { data: goals } = useSuspenseQuery(listOptions("french_goals"));
  const logT = useTable("habit_logs");
  const studiedToday = study
    .filter((s) => localDate(new Date(s.created_at)) === today)
    .reduce((a, s) => a + s.minutes, 0);
  const byId = Object.fromEntries(courses.map((c) => [c.id, c]));

  const classes = sessions.filter((s) => s.weekday === weekdayOf(today));
  const nextClass = classes.find((s) => hhmm(s.end_time) > nowTime);
  const upcoming = upcomingEvents(events, google.data ?? [], today).slice(0, 8);
  const todayTodos = todos.filter((t) => t.due_date <= today && !(t.done && t.due_date < today));
  const reading = books.filter((b) => b.status === "reading");
  const watch = movies.filter((m) => m.status === "watchlist").slice(0, 4);
  const greet = greeting(now);
  // Not in the loader: the dashboard must still open if quotes can't be read.
  const quotes = useQuery(listOptions("book_quotes"));
  const dailyQuote = quoteOfTheDay(quotes.data ?? [], today);
  const quoteBook = dailyQuote ? books.find((b) => b.id === dailyQuote.book_id) : undefined;
  const week = academicWeek(today);
  const month = today.slice(0, 7);
  const spent = financeSummary(expenses, month).total;
  const budget = budgetStatus(
    budgets,
    month,
    spent,
    subscriptionForecast(subs, month, Number(today.slice(8, 10))).upcoming,
  );
  const dueSubs = upcomingSubscriptions(subs, today, 7);
  const erasmusDone = normalizeDone((account.data ?? user).user_metadata?.["erasmus_done"]);
  const erasmusNext = nextSteps(erasmusDone, 3);
  const activeGoals = goals.filter((g) => g.progress < g.target).slice(0, 3);
  const campus = bilkent.data
    ? relevantBilkentPosts(
        bilkent.data,
        courses.map((c) => c.code),
        4,
      )
    : [];

  // Briefing inputs from Bilkent's pages (optional: the briefing works without them).
  const menuFn = useServerFn(getCafeteriaMenu);
  const menu = useQuery({
    queryKey: ["bilkent", "menu"],
    queryFn: () => menuFn(),
    staleTime: 60 * 60_000,
    retry: 1,
  });
  const acalFn = useServerFn(getAcademicCalendar);
  const acal = useQuery({
    queryKey: ["bilkent", "academic-calendar"],
    queryFn: () => acalFn(),
    staleTime: 12 * 60 * 60_000,
    retry: 1,
  });
  const holiday =
    acal.data?.find(
      (e) =>
        e.holiday &&
        !e.time &&
        !/final/i.test(e.title) &&
        e.start <= today &&
        today <= (e.end ?? e.start),
    )?.titleTr ?? null;
  const lunch =
    menu.data
      ?.find((d) => d.date === today)
      ?.meals.find((m) => m.kind === "lunch")
      ?.items.map((x) => x.name) ?? null;
  const deadline = upcoming.find(
    (e) => (e.kind === "exam" || e.kind === "deadline") && daysLeft(e.date, today) <= 7,
  );
  const briefing = buildBriefing({
    nowTime,
    holiday,
    classes: classes.map((s) => ({
      code: byId[s.course_id]?.code ?? "Ders",
      start: hhmm(s.start_time),
      end: hhmm(s.end_time),
      room: s.room,
    })),
    nextDeadline: deadline
      ? { title: deadline.title, kind: deadline.kind, inDays: daysLeft(deadline.date, today) }
      : null,
    todos: {
      open: todayTodos.filter((t) => !t.done).length,
      high: todayTodos.filter((t) => !t.done && t.priority === 1).length,
    },
    weather: weather.data?.days[0]
      ? { code: weather.data.days[0].code, max: weather.data.days[0].max }
      : null,
    budget: budget ? { remaining: budget.remaining, daysLeft: daysLeftInMonth(today) } : null,
    subscriptions: dueSubs.map((s) => ({ title: s.title, inDays: s.inDays })),
    // The fixed lunch starts with soup; the next two items are the mains.
    lunch: lunch ? lunch.slice(1, 3) : null,
    parisInDays: departure ? daysLeft(departure, today) : null,
    money,
  });

  // Card visibility and order, saved on the account.
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<TodayLayout>(() =>
    normalizeLayout((account.data ?? user).user_metadata?.["today_layout"]),
  );
  function saveLayout(next: TodayLayout) {
    setLayout(next);
    saveUserMeta({ today_layout: next })
      .then(() => qc.invalidateQueries({ queryKey: accountOptions.queryKey }))
      .catch(() => toast.error("Düzen kaydedilemedi"));
  }
  const slot = (id: TodayCardId, node: React.ReactNode, wide = false) =>
    layout.hidden.includes(id) ? null : (
      <div
        key={id}
        style={{ order: layout.order.indexOf(id) }}
        className={`min-w-0 ${wide ? "md:col-span-2" : ""}`}
      >
        {node}
      </div>
    );

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">
            <span className="capitalize">
              {format(new Date(today + "T12:00:00"), "EEEE, d MMMM", { locale: tr })}
            </span>
            {week && <span> · dönemin {week}. haftası</span>}
          </p>
          <h1 className="mt-0.5 text-4xl font-bold">
            {greet}, {name}
          </h1>
          {dailyQuote && (
            <Link
              to="/library"
              search={{ tab: "books" }}
              className="mt-3 block max-w-2xl text-sm text-muted-foreground hover:text-foreground"
            >
              <span className="italic">
                “
                {dailyQuote.text.length > 220
                  ? `${dailyQuote.text.slice(0, 220)}…`
                  : dailyQuote.text}
                ”
              </span>
              {quoteBook && (
                <span className="not-italic">
                  {" "}
                  — {quoteBook.title}
                  {quoteBook.author ? `, ${quoteBook.author}` : ""}
                </span>
              )}
            </Link>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={editing}
          onClick={() => setEditing(!editing)}
        >
          <LayoutGrid className="h-4 w-4" />
          Düzenle
        </Button>
      </header>

      {briefing.length > 0 && (
        <section className="-mt-4 mb-8 max-w-2xl" aria-label="Bugün kısaca">
          <p className="text-[15px] leading-relaxed text-foreground/85">{briefing.join(" ")}</p>
        </section>
      )}

      {editing && (
        <TodayLayoutEditor
          layout={layout}
          onChange={saveLayout}
          onClose={() => setEditing(false)}
        />
      )}

      <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        {slot(
          "weather",
          <section className="panel flex flex-wrap items-center gap-4 p-5">
            {weather.data ? (
              <>
                <WeatherIcon code={weather.data.code} className="h-10 w-10 text-muted-foreground" />
                <div className="flex-1">
                  <p className="font-display text-4xl font-bold">{weather.data.temp}°</p>
                  <p className="text-xs text-muted-foreground">
                    Bilkent · {weatherLabel(weather.data.code).text}
                  </p>
                </div>
                <div className="flex gap-3 text-center text-xs">
                  {weather.data.days.slice(1, 4).map((d) => (
                    <div key={d.date}>
                      <p className="text-muted-foreground">
                        {format(new Date(d.date + "T00:00"), "EEE", { locale: tr })}
                      </p>
                      <WeatherIcon
                        code={d.code}
                        className="mx-auto my-1 h-4 w-4 text-muted-foreground"
                      />
                      <p>
                        {d.max}°<span className="text-muted-foreground">/{d.min}°</span>
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : weather.isError ? (
              <div>
                <p role="status" className="text-sm text-muted-foreground">
                  Hava durumu şu an alınamıyor.
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={weather.isFetching}
                  onClick={() => weather.refetch()}
                >
                  Tekrar dene
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Hava durumu yükleniyor…</p>
            )}
          </section>,
        )}
        {slot(
          "focus",
          <Link
            to="/routines"
            className="panel flex items-center justify-between p-5 hover:border-primary"
          >
            <div>
              <CardTitle to="/routines" link={false}>
                Bugün çalışma
              </CardTitle>
              <p className="mt-1 font-display text-4xl font-bold">
                {studiedToday}
                <span className="text-lg text-muted-foreground"> dk</span>
              </p>
            </div>
            <span className="text-sm font-medium text-primary">Odaklan →</span>
          </Link>,
        )}
        {slot(
          "habits",
          <section className="panel p-5">
            <CardTitle to="/routines" className="mb-3">
              Alışkanlıklar
            </CardTitle>
            {!habits.length && (
              <Link
                to="/routines"
                hash="habits"
                className="text-sm text-muted-foreground hover:text-primary"
              >
                + Alışkanlık ekle
              </Link>
            )}
            <div className="flex flex-wrap gap-2">
              {habits.map((h) => {
                const dates = logs.filter((l) => l.habit_id === h.id).map((l) => l.date);
                const done = dates.includes(today);
                const log = logs.find((l) => l.habit_id === h.id && l.date === today);
                return (
                  <button
                    key={h.id}
                    title={h.name}
                    onClick={() =>
                      log
                        ? logT.remove.mutate(log.id)
                        : logT.insert.mutate({ habit_id: h.id, date: today })
                    }
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm ${done ? "border-primary bg-primary/10" : "border-border"}`}
                  >
                    {h.emoji} {h.name}
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {streak(dates, today)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>,
        )}

        {slot(
          "classes",
          <Card title="Bugünkü dersler" to="/schedule">
            {!classes.length && <Empty>Bugün ders yok.</Empty>}
            <ul className="space-y-2">
              {classes.map((s) => {
                const c = byId[s.course_id];
                const isNext = s.id === nextClass?.id;
                const past = hhmm(s.end_time) <= nowTime;
                return (
                  <li
                    key={s.id}
                    className={`relative overflow-hidden rounded-lg p-3 pl-4 ${isNext ? "bg-accent" : "bg-secondary"} ${past ? "opacity-50" : ""}`}
                  >
                    <span className={`absolute inset-y-0 left-0 w-1 ${colorOf(c?.color)}`} />
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{c?.code}</p>
                      {isNext && (
                        <span className="text-[10px] font-semibold uppercase text-primary">
                          Sıradaki
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {hhmm(s.start_time)}–{hhmm(s.end_time)} {s.room && `· ${s.room}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Card>,
        )}

        {slot(
          "upcoming",
          <Card title="Yaklaşan sınav & teslimler" to="/plan">
            {google.isLoading && (
              <p className="mb-2 text-xs text-muted-foreground">Google Takvim yükleniyor…</p>
            )}
            {google.isError && (
              <p className="mb-2 text-xs text-muted-foreground">
                Google Takvim alınamadı.{" "}
                <Button size="sm" variant="ghost" onClick={() => google.refetch()}>
                  Tekrar dene
                </Button>
              </p>
            )}
            {!upcoming.length && <Empty>Yaklaşan bir şey yok.</Empty>}
            <ul className="space-y-2">
              {upcoming.map((e) => {
                const d = daysLeft(e.date, today);
                return (
                  <li key={e.id} className="flex items-center gap-3 rounded-lg bg-secondary p-3">
                    <div className="w-12 text-center">
                      <p className="font-display text-2xl font-bold leading-none text-primary">
                        {d}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {d === 0 ? "bugün" : "gün kaldı"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{e.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.source === "Google Takvim" ? e.source : EVENT_KINDS[e.kind]} ·{" "}
                        {format(new Date(e.date + "T00:00"), "d MMM", { locale: tr })}{" "}
                        {hhmm(e.time)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>,
        )}

        {slot(
          "todos",
          <Card title="Bugün yapılacaklar" to="/todos">
            {!todayTodos.length && <Empty>Bugün için görev yok.</Empty>}
            <ul className="space-y-2">
              {todayTodos.slice(0, 7).map((t) => (
                <TodoItem key={t.id} t={t} />
              ))}
            </ul>
          </Card>,
        )}

        {slot(
          "news",
          <Card title="Günün özeti" to="/news">
            <NewsBriefCompact />
          </Card>,
          true,
        )}

        {slot(
          "reading",
          <Card title="Okuma & izleme" to="/library">
            {!reading.length && !watch.length && <Empty>Listelerin boş.</Empty>}
            {reading.map((b) => (
              <p key={b.id} className="text-sm">
                <span className="text-muted-foreground">Okuyorsun · </span>
                {b.title}{" "}
                {b.pages ? (
                  <span className="text-xs text-muted-foreground">
                    {b.current_page}/{b.pages}
                  </span>
                ) : null}
              </p>
            ))}
            {watch.length > 0 && <p className="eyebrow mb-1 mt-4">İzlenecek</p>}
            {watch.map((m) => (
              <p key={m.id} className="text-sm">
                <span className="text-muted-foreground">İzlenecek · </span>
                {m.title}
              </p>
            ))}
          </Card>,
        )}

        {slot(
          "finance",
          <Card title="Finans" to="/finance">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Bu ay harcanan</p>
                <p className="font-display text-2xl font-bold tabular-nums">{money(spent)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Kalan bütçe</p>
                {budget ? (
                  <p
                    className={`font-display text-2xl font-bold tabular-nums ${budget.remaining < 0 ? "text-destructive" : ""}`}
                  >
                    {money(budget.remaining)}
                  </p>
                ) : (
                  <Link to="/finance" className="text-sm text-muted-foreground hover:text-primary">
                    + Bütçe belirle
                  </Link>
                )}
              </div>
            </div>
            {budget && (
              <>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary"
                  role="progressbar"
                  aria-label="Bütçe kullanımı"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, Math.round(budget.ratio * 100))}
                >
                  <div
                    className={`h-full ${budget.ratio > 1 ? "bg-destructive" : budget.ratio > 0.8 ? "bg-chart-4" : "bg-primary"}`}
                    style={{ width: `${Math.min(100, budget.ratio * 100)}%` }}
                  />
                </div>
                {budget.over && (
                  <p className="mt-2 text-xs text-destructive">
                    Kalan aboneliklerle ay sonunda bütçe aşılabilir ({money(budget.projected)}).
                  </p>
                )}
              </>
            )}
            <p className="eyebrow mb-2 mt-5">Yaklaşan ödemeler · 7 gün</p>
            {!dueSubs.length && (
              <p className="text-sm text-muted-foreground">
                Önümüzdeki hafta abonelik ödemesi yok.
              </p>
            )}
            <ul className="space-y-2">
              {dueSubs.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-secondary p-3 text-sm"
                >
                  <span className="min-w-0 truncate font-medium">{s.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {s.inDays === 0
                      ? "bugün"
                      : s.inDays === 1
                        ? "yarın"
                        : format(new Date(s.date + "T12:00:00"), "d MMM", { locale: tr })}{" "}
                    ·{" "}
                    <span className="tabular-nums text-foreground">{money(Number(s.amount))}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>,
        )}

        {slot(
          "sciencespo",
          <Card title="Sciences Po 2027" to="/sciences-po" lang="en">
            {departure && daysLeft(departure, today) >= 0 && (
              <p className="mb-3 flex items-baseline gap-2">
                <span className="font-display text-4xl font-bold">
                  {daysLeft(departure, today)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {daysLeft(departure, today) === 0
                    ? "Bugün Paris'e gidiyorsun"
                    : "gün sonra Paris"}
                </span>
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Erasmus listesi:{" "}
              <strong className="text-foreground">
                {erasmusDone.length} / {ERASMUS_ITEMS.length}
              </strong>{" "}
              adım
              {!departure && (
                <>
                  {" "}
                  ·{" "}
                  <Link to="/sciences-po" className="hover:text-primary">
                    gidiş tarihini ekle
                  </Link>
                </>
              )}
            </p>
            {erasmusNext.length > 0 && (
              <ol className="mt-3 space-y-1.5 text-sm">
                {erasmusNext.map((s) => (
                  <li key={s.id} className="flex gap-2">
                    <span className="text-muted-foreground">·</span>
                    <span className="min-w-0">{s.title}</span>
                  </li>
                ))}
              </ol>
            )}
            {activeGoals.length > 0 && <p className="eyebrow mb-2 mt-4">Fransızca</p>}
            <ul className="space-y-3">
              {activeGoals.map((g) => (
                <li key={g.id} className="text-sm">
                  <div className="mb-1 flex justify-between gap-2">
                    <span className="truncate">{g.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {g.progress}/{g.target} {g.unit}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-chart-3"
                      style={{ width: `${Math.min(100, (g.progress / g.target) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>,
        )}

        {slot(
          "cafeteria",
          <Card title="Yemekhane" to="/bilkent">
            <CafeteriaToday />
          </Card>,
        )}

        {slot(
          "bilkent",
          <Card title="Bilkent" to="/bilkent">
            {bilkent.isLoading && <p className="text-sm text-muted-foreground">Yükleniyor…</p>}
            {bilkent.isError && (
              <p className="text-sm text-muted-foreground">
                Bilkent sitesine ulaşılamadı.{" "}
                <Button size="sm" variant="ghost" onClick={() => bilkent.refetch()}>
                  Tekrar dene
                </Button>
              </p>
            )}
            {bilkent.isSuccess && !campus.length && <Empty>Şu an yeni duyuru yok.</Empty>}
            <ul className="space-y-2">
              {campus.map((p) => (
                <li key={p.link || p.title} className="rounded-lg bg-secondary p-3 text-sm">
                  <p className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                    {p.kind === "announcement" ? "Duyuru" : "Etkinlik"}
                    {p.mine && (
                      <span className="rounded bg-primary/15 px-1.5 py-px normal-case tracking-normal text-primary">
                        senin bölümün
                      </span>
                    )}
                  </p>
                  {p.link ? (
                    <a
                      href={p.link}
                      target="_blank"
                      rel="noreferrer"
                      className="line-clamp-2 hover:text-primary"
                    >
                      {p.title}
                    </a>
                  ) : (
                    <p className="line-clamp-2">{p.title}</p>
                  )}
                </li>
              ))}
            </ul>
          </Card>,
        )}
      </div>
      {layout.hidden.length > 0 && !editing && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {layout.hidden.length} kart gizli ·{" "}
          <button
            className="underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => setEditing(true)}
          >
            Bugün ekranını düzenle
          </button>
        </p>
      )}
    </div>
  );
}
