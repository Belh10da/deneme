import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { getEurRate } from "@/lib/rates.functions";
import { ChevronLeft, ChevronRight, Download, Plus, Repeat, Wallet } from "lucide-react";
import { downloadFile, toCsv } from "@/lib/export";
import { Area, AreaChart, Cell, Pie, PieChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Choice, DeleteButton, Stat, chartColors } from "@/components/ModuleUI";
import { listOptions, useTable } from "@/lib/db";
import { localDate } from "@/lib/dashboard";
import {
  CATEGORIES,
  budgetStatus,
  eurToTry,
  financeSummary,
  formatMoney,
  monthChange,
  shiftMonth,
  subscriptionForecast,
  type Currency,
} from "@/lib/finance";
import { pageMeta } from "@/lib/page-meta";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => pageMeta("Finans", "Harcamalar, abonelikler ve aylık bütçe takibi."),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("finance_expenses", "date")),
      context.queryClient.ensureQueryData(
        listOptions("finance_subscriptions", "billing_day", true),
      ),
      context.queryClient.ensureQueryData(listOptions("finance_budgets", "month")),
    ]),
  component: FinancePage,
});

const DISPLAY_KEY = "hub:finance-display";
const readDisplay = (): Currency => {
  try {
    return localStorage.getItem(DISPLAY_KEY) === "EUR" ? "EUR" : "TRY";
  } catch {
    return "TRY";
  }
};
const monthLabel = (month: string) =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });

function FinancePage() {
  const { data: expenses } = useSuspenseQuery(listOptions("finance_expenses", "date"));
  const { data: subs } = useSuspenseQuery(
    listOptions("finance_subscriptions", "billing_day", true),
  );
  const { data: budgets } = useSuspenseQuery(listOptions("finance_budgets", "month"));
  const expenseT = useTable("finance_expenses"),
    subT = useTable("finance_subscriptions"),
    budgetT = useTable("finance_budgets");

  const today = localDate(new Date());
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [catFilter, setCatFilter] = useState("Tümü");
  const [display, setDisplayState] = useState<Currency>(readDisplay);
  const [exp, setExp] = useState({
    title: "",
    amount: "",
    category: CATEGORIES[0] ?? "Diğer",
    date: today,
    currency: display,
  });
  const [sub, setSub] = useState({ title: "", amount: "", billing_day: "1" });
  const [budgetInput, setBudgetInput] = useState("");
  const [adding, setAdding] = useState(false);

  const rateFn = useServerFn(getEurRate);
  const latest = useQuery({
    queryKey: ["eur-rate", "latest"],
    queryFn: () => rateFn({ data: {} }),
    staleTime: 60 * 60_000,
    retry: 1,
  });
  const rate = latest.data?.rate ?? null;
  // Everything is stored in TRY; in € view amounts are shown at today's rate.
  const cur: Currency = display === "EUR" && rate ? "EUR" : "TRY";
  const k = cur === "EUR" && rate ? 1 / rate : 1;
  const m = (v: number) => formatMoney(v * k, cur);
  function setDisplay(c: Currency) {
    setDisplayState(c);
    setExp((e) => ({ ...e, currency: c }));
    try {
      localStorage.setItem(DISPLAY_KEY, c);
    } catch {
      /* ignore */
    }
  }

  async function addExpense(e: FormEvent) {
    e.preventDefault();
    const value = Number(exp.amount);
    if (!(value > 0)) {
      toast.error("Geçerli bir tutar gir");
      return;
    }
    setAdding(true);
    try {
      const base = { title: exp.title.trim(), category: exp.category, date: exp.date };
      if (exp.currency === "EUR") {
        const r = await rateFn({ data: { date: exp.date } });
        const amount = eurToTry(value, r.rate);
        await expenseT.insert.mutateAsync({
          ...base,
          amount,
          currency: "EUR",
          original_amount: value,
        });
        toast.success(`${formatMoney(value, "EUR")} → ${formatMoney(amount, "TRY")}`, {
          description: `${r.date} kuru: 1 € = ${r.rate.toLocaleString("tr-TR")} ₺`,
        });
      } else {
        await expenseT.insert.mutateAsync({ ...base, amount: value });
      }
      setExp({ ...exp, title: "", amount: "" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Harcama eklenemedi");
    } finally {
      setAdding(false);
    }
  }

  const summary = financeSummary(expenses, month);
  const prev = financeSummary(expenses, shiftMonth(month, -1)).total;
  const change = monthChange(summary.total, prev);
  // Upcoming subscriptions only make sense for the current month; past months are already recorded.
  const todayDay = month === thisMonth ? Number(today.slice(8, 10)) : month < thisMonth ? 31 : 0;
  const forecast = subscriptionForecast(subs, month, todayDay);
  const budget = budgetStatus(budgets, month, summary.total, forecast.upcoming);
  const budgetRow = budgets.find((b) => b.month.startsWith(month) && b.category === "Toplam");
  const pieData = summary.categories
    .filter((c) => c.value > 0)
    .map((c, i) => ({
      ...c,
      value: Math.round(c.value * k * 100) / 100,
      fill: chartColors[i % chartColors.length],
    }));
  const daily = summary.daily.map((d) => ({ ...d, total: Math.round(d.total * k * 100) / 100 }));
  const rows = summary.rows.filter((r) => catFilter === "Tümü" || r.category === catFilter);

  function saveBudget(e: FormEvent) {
    e.preventDefault();
    const entered = Number(budgetInput);
    if (!(entered > 0)) {
      toast.error("Geçerli bir tutar gir");
      return;
    }
    const amount = cur === "EUR" && rate ? eurToTry(entered, rate) : entered;
    const done = {
      onSuccess: () => {
        setBudgetInput("");
        toast.success("Bütçe kaydedildi");
      },
    };
    if (budgetRow) budgetT.update.mutate({ id: budgetRow.id, amount }, done);
    else budgetT.insert.mutate({ month: `${month}-01`, category: "Toplam", amount }, done);
  }

  return (
    <div className="max-w-7xl min-w-0">
      <PageHeader
        eyebrow="Kişisel bütçe"
        title="Finans"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Önceki ay"
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-32 text-center font-medium capitalize">{monthLabel(month)}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sonraki ay"
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            {month !== thisMonth && (
              <Button variant="secondary" size="sm" onClick={() => setMonth(thisMonth)}>
                Bu ay
              </Button>
            )}
            <div
              className="ml-2 flex rounded-lg bg-secondary p-0.5 text-sm"
              role="group"
              aria-label="Gösterilen para birimi"
            >
              {(["TRY", "EUR"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={display === c}
                  onClick={() => setDisplay(c)}
                  className={`rounded-md px-2.5 py-1 ${display === c ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}
                >
                  {c === "TRY" ? "₺" : "€"}
                </button>
              ))}
            </div>
          </div>
        }
      />
      {display === "EUR" && (
        <p className="-mt-4 mb-6 text-xs text-muted-foreground" role="status">
          {rate
            ? `Tutarlar € olarak gösteriliyor · 1 € = ${rate.toLocaleString("tr-TR")} ₺ (${latest.data?.date}, ${latest.data?.source})`
            : latest.isError
              ? "Kur alınamadı, tutarlar ₺ gösteriliyor."
              : "Kur alınıyor…"}
        </p>
      )}

      <div className="mb-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
        <Stat
          label="Harcanan"
          value={m(summary.total)}
          detail={
            change === null
              ? "Geçen ayla kıyas yok"
              : `Geçen aya göre ${change > 0 ? "+" : ""}%${change}`
          }
        />
        <Stat
          label="Bütçe"
          value={budget ? m(budget.limit) : "—"}
          detail={budget ? `Kalan ${m(budget.remaining)}` : "Bu ay için bütçe yok"}
        />
        <Stat
          label="Abonelikler"
          value={m(forecast.monthly)}
          detail={`${forecast.count} aktif · ${m(forecast.upcoming)} ödenecek`}
        />
        <Stat
          label="Ay sonu tahmini"
          value={m(budget?.projected ?? summary.total + forecast.upcoming)}
          detail={
            budget
              ? budget.over
                ? "Bütçe aşılabilir"
                : "Bütçe içinde"
              : "Harcanan + kalan abonelikler"
          }
        />
      </div>

      {budget && (
        <div className="mb-8">
          <div className="mb-2 flex justify-between text-sm text-muted-foreground">
            <span>Bütçe kullanımı</span>
            <span>%{Math.round(budget.ratio * 100)}</span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.round(budget.ratio * 100))}
            aria-label="Bütçe kullanımı"
          >
            <div
              className={`h-full ${budget.ratio > 1 ? "bg-destructive" : budget.ratio > 0.8 ? "bg-chart-4" : "bg-primary"}`}
              style={{ width: `${Math.min(100, budget.ratio * 100)}%` }}
            />
          </div>
        </div>
      )}

      <Tabs defaultValue="expenses">
        <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap">
          <TabsTrigger value="expenses">
            <Wallet className="mr-2 h-4 w-4" />
            Harcamalar
          </TabsTrigger>
          <TabsTrigger value="subs">
            <Repeat className="mr-2 h-4 w-4" />
            Abonelikler
          </TabsTrigger>
        </TabsList>

        <TabsContent value="expenses">
          <form className="mb-6 flex flex-wrap gap-2" onSubmit={addExpense}>
            <Input
              required
              aria-label="Harcama açıklaması"
              placeholder="Ne aldın? (ör. Market)"
              className="min-w-48 flex-1"
              value={exp.title}
              onChange={(e) => setExp({ ...exp, title: e.target.value })}
            />
            <div className="flex">
              <Input
                required
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                aria-label="Tutar"
                placeholder={`Tutar ${exp.currency === "EUR" ? "€" : "₺"}`}
                className="w-28 rounded-r-none"
                value={exp.amount}
                onChange={(e) => setExp({ ...exp, amount: e.target.value })}
              />
              <select
                aria-label="Para birimi"
                className="h-9 rounded-r-md border border-l-0 border-input bg-secondary px-2 text-sm"
                value={exp.currency}
                onChange={(e) => setExp({ ...exp, currency: e.target.value as Currency })}
              >
                <option value="TRY">₺</option>
                <option value="EUR">€</option>
              </select>
            </div>
            <Choice
              label="Kategori"
              value={exp.category}
              options={CATEGORIES}
              onChange={(category) => setExp({ ...exp, category })}
              className="w-40"
            />
            <Input
              required
              type="date"
              aria-label="Harcama tarihi"
              className="w-44"
              value={exp.date}
              onChange={(e) => setExp({ ...exp, date: e.target.value })}
            />
            <Button disabled={adding}>
              <Plus className="mr-2 h-4 w-4" />
              {adding ? "Ekleniyor…" : "Ekle"}
            </Button>
          </form>

          <div className="mb-8 grid gap-8 lg:grid-cols-2">
            <section className="min-w-0">
              <h2 className="mb-4 text-lg font-semibold">Ay içi kümülatif harcama</h2>
              <ChartContainer
                config={{ total: { label: "Toplam", color: "var(--chart-1)" } }}
                className="h-64 w-full aspect-auto"
              >
                <AreaChart data={daily}>
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis tickLine={false} axisLine={false} width={60} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  {budget && (
                    <ReferenceLine
                      y={Math.round(budget.limit * k)}
                      stroke="var(--destructive)"
                      strokeDasharray="4 4"
                      label={{
                        value: "Bütçe",
                        position: "insideTopRight",
                        fill: "var(--muted-foreground)",
                        fontSize: 12,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--color-total)"
                    fill="var(--color-total)"
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ChartContainer>
            </section>
            <section className="min-w-0">
              <h2 className="mb-4 text-lg font-semibold">Kategoriler</h2>
              {pieData.length ? (
                <div className="flex flex-wrap items-center gap-6">
                  <ChartContainer
                    config={{ value: { label: "Tutar" } }}
                    className="h-56 w-56 aspect-square"
                  >
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={90}
                      >
                        {pieData.map((p) => (
                          <Cell key={p.name} fill={p.fill} />
                        ))}
                      </Pie>
                      <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                    </PieChart>
                  </ChartContainer>
                  <ul className="min-w-40 flex-1 space-y-2 text-sm">
                    {[...pieData]
                      .sort((a, b) => b.value - a.value)
                      .map((p) => (
                        <li key={p.name} className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2">
                            <span className="h-3 w-3 rounded-sm" style={{ background: p.fill }} />
                            {p.name}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {formatMoney(p.value, cur)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : (
                <p className="py-20 text-center text-muted-foreground">Bu ay harcama yok</p>
              )}
            </section>
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Kayıtlar</h2>
            <div className="flex items-center gap-2">
              <div className="w-44">
                <Choice
                  label="Kategori filtresi"
                  value={catFilter}
                  options={["Tümü", ...CATEGORIES]}
                  onChange={setCatFilter}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={!rows.length}
                onClick={() =>
                  downloadFile(
                    `harcamalar-${month}.csv`,
                    toCsv(
                      ["Tarih", "Açıklama", "Kategori", "Tutar (TL)", "Para birimi", "Özgün tutar"],
                      rows.map((r) => [
                        r.date,
                        r.title,
                        r.category,
                        Number(r.amount),
                        r.currency ?? "TRY",
                        r.original_amount == null ? null : Number(r.original_amount),
                      ]),
                    ),
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <Download className="mr-2 h-4 w-4" />
                CSV
              </Button>
            </div>
          </div>
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    {["Tarih", "Açıklama", "Kategori", "Tutar", ""].map((h, i) => (
                      <th key={i} className="p-3 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b">
                      <td className="p-3 tabular-nums">
                        {new Date(`${r.date}T12:00:00`).toLocaleDateString("tr-TR", {
                          day: "numeric",
                          month: "short",
                        })}
                      </td>
                      <td className="p-3">{r.title}</td>
                      <td className="p-3 text-muted-foreground">{r.category}</td>
                      <td className="p-3 tabular-nums">
                        {r.currency === "EUR" && r.original_amount != null ? (
                          <>
                            {formatMoney(Number(r.original_amount), "EUR")}
                            <span className="block text-xs text-muted-foreground">
                              {formatMoney(Number(r.amount), "TRY")}
                            </span>
                          </>
                        ) : (
                          <>
                            {formatMoney(Number(r.amount), "TRY")}
                            {cur === "EUR" && (
                              <span className="block text-xs text-muted-foreground">
                                ≈ {m(Number(r.amount))}
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td>
                        <DeleteButton
                          label={`${r.title} sil`}
                          onClick={() => expenseT.remove.mutate(r.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Bu ay için kayıt yok. Yukarıdan ilk harcamanı ekle.</Empty>
          )}

          <form className="mt-8 flex flex-wrap items-end gap-2 border-t pt-6" onSubmit={saveBudget}>
            <label className="text-sm">
              <span className="capitalize">{monthLabel(month)}</span> bütçesi (
              {cur === "EUR" ? "€" : "₺"})
              <Input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                aria-label="Aylık bütçe"
                placeholder={
                  budgetRow
                    ? String(Math.round(Number(budgetRow.amount) * k))
                    : cur === "EUR"
                      ? "ör. 900"
                      : "ör. 15000"
                }
                className="mt-2 w-40"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
              />
            </label>
            <Button
              variant="secondary"
              disabled={budgetT.insert.isPending || budgetT.update.isPending}
            >
              {budgetRow ? "Bütçeyi güncelle" : "Bütçe belirle"}
            </Button>
            {budgetRow && (
              <DeleteButton
                label="Bütçeyi kaldır"
                onClick={() => budgetT.remove.mutate(budgetRow.id)}
              />
            )}
          </form>
        </TabsContent>

        <TabsContent value="subs">
          <form
            className="mb-6 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const amount = Number(sub.amount),
                billing_day = Number(sub.billing_day);
              if (!(amount > 0)) {
                toast.error("Geçerli bir tutar gir");
                return;
              }
              if (!Number.isInteger(billing_day) || billing_day < 1 || billing_day > 31) {
                toast.error("Ödeme günü 1–31 arası olmalı");
                return;
              }
              subT.insert.mutate(
                { title: sub.title.trim(), amount, billing_day },
                { onSuccess: () => setSub({ ...sub, title: "", amount: "" }) },
              );
            }}
          >
            <Input
              required
              aria-label="Abonelik adı"
              placeholder="Abonelik (ör. Spotify)"
              className="min-w-48 flex-1"
              value={sub.title}
              onChange={(e) => setSub({ ...sub, title: e.target.value })}
            />
            <Input
              required
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              aria-label="Aylık tutar"
              placeholder="Aylık ₺"
              className="w-32"
              value={sub.amount}
              onChange={(e) => setSub({ ...sub, amount: e.target.value })}
            />
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Ödeme günü
              <Input
                required
                type="number"
                min="1"
                max="31"
                step="1"
                aria-label="Ödeme günü"
                className="w-20"
                value={sub.billing_day}
                onChange={(e) => setSub({ ...sub, billing_day: e.target.value })}
              />
            </label>
            <Button disabled={subT.insert.isPending}>
              <Plus className="mr-2 h-4 w-4" />
              Ekle
            </Button>
          </form>
          <p className="mb-4 text-sm text-muted-foreground">
            Abonelikler ay sonu tahminine eklenir ama harcama olarak kaydedilmez; ödendiğinde
            Harcamalar'a ekleyebilirsin.
          </p>
          {subs.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {subs.map((s) => (
                <article
                  key={s.id}
                  className={`flex items-center gap-4 rounded-lg border bg-card p-4 ${s.active ? "" : "opacity-60"}`}
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-semibold">{s.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      Her ayın {s.billing_day}. günü · {m(Number(s.amount))}
                    </p>
                  </div>
                  <Switch
                    checked={s.active}
                    aria-label={`${s.title} aktif`}
                    onCheckedChange={(active) => subT.update.mutate({ id: s.id, active })}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    title="Bu ayın harcamalarına ekle"
                    onClick={() =>
                      expenseT.insert.mutate(
                        {
                          title: s.title,
                          amount: Number(s.amount),
                          category: "Abonelik",
                          date: today,
                        },
                        { onSuccess: () => toast.success(`${s.title} harcamalara eklendi`) },
                      )
                    }
                  >
                    Ödendi
                  </Button>
                  <DeleteButton label={`${s.title} sil`} onClick={() => subT.remove.mutate(s.id)} />
                </article>
              ))}
            </div>
          ) : (
            <Empty>Netflix, Spotify, telefon faturası gibi düzenli ödemelerini ekle.</Empty>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
