import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { accountOptions, parisDeparture, saveUserMeta } from "@/lib/account";
import { daysLeft, localDate } from "@/lib/dashboard";
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { ErasmusChecklist } from "@/components/ErasmusChecklist";
import { ERASMUS_ITEMS, normalizeDone } from "@/lib/erasmus-checklist";
import { useMoveBoardTasks } from "@/lib/board-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { Choice, DeleteButton } from "@/components/ModuleUI";
import { listOptions, useTable } from "@/lib/db";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/sciences-po")({
  head: () =>
    pageMeta(
      "Sciences Po 2027",
      "Erasmus kontrol listesi, Fransızca hedefleri ve ders eşleştirmeleri.",
    ),
  loader: ({ context }) =>
    Promise.all([
      ...["exchange_tasks", "french_goals", "credit_transfers"].map((t) =>
        context.queryClient.ensureQueryData(
          listOptions(t as "exchange_tasks" | "french_goals" | "credit_transfers"),
        ),
      ),
      context.queryClient.ensureQueryData(accountOptions),
    ]),
  component: ExchangePage,
});
const approvals = [
  { value: "pending", label: "Onay bekliyor" },
  { value: "approved", label: "Onaylandı" },
  { value: "rejected", label: "Reddedildi" },
];

function ExchangePage() {
  const { data: tasks } = useSuspenseQuery(listOptions("exchange_tasks"));
  const { data: goals } = useSuspenseQuery(listOptions("french_goals"));
  const { data: transfers } = useSuspenseQuery(listOptions("credit_transfers"));
  const goalT = useTable("french_goals"),
    transferT = useTable("credit_transfers");
  const [goal, setGoal] = useState({ title: "", target: "60", unit: "dk", due_date: "" });
  const [transfer, setTransfer] = useState({
    home_course: "",
    host_course: "",
    home_credits: "3",
    host_ects: "6",
  });
  const qc = useQueryClient();
  const { data: user } = useSuspenseQuery(accountOptions);
  const departure = parisDeparture(user.user_metadata);
  const today = localDate(new Date());
  const daysToGo = departure ? daysLeft(departure, today) : 0;
  const erasmusDone = normalizeDone(user.user_metadata["erasmus_done"]);
  const dueBefore = ERASMUS_ITEMS.filter(
    (i) => i.phase === "before" && !erasmusDone.includes(i.id),
  ).length;
  const approved = transfers.filter((t) => t.status === "approved");
  useMoveBoardTasks(tasks, user.user_metadata);
  const saveDeparture = useMutation({
    mutationFn: (date: string | null) => saveUserMeta({ paris_departure: date }),
    onSuccess: () => qc.invalidateQueries({ queryKey: accountOptions.queryKey }),
    onError: () => toast.error("Tarih kaydedilemedi"),
  });
  return (
    <div className="max-w-7xl min-w-0">
      <PageHeader
        eyebrow="Bahar dönemi · Paris"
        title="Sciences Po 2027"
        action={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Gidiş tarihi
            <Input
              type="date"
              aria-label="Paris'e gidiş tarihi"
              className="w-44"
              value={departure ?? ""}
              onChange={(e) => saveDeparture.mutate(e.target.value || null)}
            />
          </label>
        }
      />
      {departure && (
        <p className="-mt-4 mb-6 text-sm">
          {daysToGo > 0 ? (
            <>
              Paris'e <strong className="font-display text-2xl">{daysToGo}</strong> gün · gitmeden
              önce <strong>{dueBefore}</strong> Erasmus adımı kaldı
            </>
          ) : daysToGo === 0 ? (
            <strong>Bugün Paris'e gidiyorsun. Bon voyage.</strong>
          ) : (
            <>Paris'tesin · {-daysToGo}. gün</>
          )}
        </p>
      )}
      {/* One line instead of four stat boxes. */}
      <p className="mb-6 text-sm text-muted-foreground">
        Erasmus listesi{" "}
        <strong className="text-foreground">
          {erasmusDone.length}/{ERASMUS_ITEMS.length}
        </strong>{" "}
        · Fransızca hedefi{" "}
        <strong className="text-foreground">
          {goals.filter((g) => g.progress >= g.target).length}/{goals.length}
        </strong>{" "}
        · onaylanan ders <strong className="text-foreground">{approved.length}</strong> (
        {approved.reduce((s, t) => s + Number(t.host_ects), 0)} ECTS)
      </p>
      <Tabs defaultValue="erasmus">
        <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap">
          <TabsTrigger value="erasmus">Erasmus listesi</TabsTrigger>
          <TabsTrigger value="french">Fransızca</TabsTrigger>
          <TabsTrigger value="credits">Ders eşleştirme</TabsTrigger>
          {/* The Paris budget and trips live on the Erasmus routes page; one budget, not two. */}
          <Link
            to="/rotalar"
            hash="paris"
            className="inline-flex items-center rounded-sm px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Paris bütçesi ve rotalar →
          </Link>
        </TabsList>
        <TabsContent value="erasmus">
          <ErasmusChecklist metadata={user.user_metadata} />
        </TabsContent>
        <TabsContent value="french">
          <form
            className="mb-6 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              goalT.insert.mutate(
                {
                  title: goal.title.trim(),
                  target: Number(goal.target),
                  unit: goal.unit,
                  due_date: goal.due_date || null,
                },
                { onSuccess: () => setGoal({ ...goal, title: "" }) },
              );
            }}
          >
            <Input
              required
              aria-label="Fransızca hedefi"
              placeholder="Pratik hedefi"
              className="min-w-48 flex-1"
              value={goal.title}
              onChange={(e) => setGoal({ ...goal, title: e.target.value })}
            />
            <Input
              required
              type="number"
              min="1"
              step="1"
              aria-label="Hedef miktarı"
              className="w-24"
              value={goal.target}
              onChange={(e) => setGoal({ ...goal, target: e.target.value })}
            />
            <Choice
              label="Hedef birimi"
              value={goal.unit}
              options={["dk", "kelime", "oturum", "sayfa"]}
              onChange={(unit) => setGoal({ ...goal, unit })}
              className="w-32"
            />
            <Input
              type="date"
              aria-label="Hedef son tarihi"
              className="w-44"
              value={goal.due_date}
              onChange={(e) => setGoal({ ...goal, due_date: e.target.value })}
            />
            <Button disabled={goalT.insert.isPending}>Hedef ekle</Button>
          </form>
          <div className="grid gap-4 md:grid-cols-2">
            {goals.map((g) => (
              <article className="rounded-lg border bg-card p-5" key={g.id}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="break-words font-semibold">{g.title}</h2>
                  <DeleteButton
                    label={`${g.title} sil`}
                    onClick={() => goalT.remove.mutate(g.id)}
                  />
                </div>
                <p className="mb-3 text-sm text-muted-foreground">
                  {g.progress} / {g.target} {g.unit}
                  {g.due_date && ` · ${g.due_date}`}
                </p>
                <progress
                  className="module-progress h-2 w-full"
                  max={g.target}
                  value={Math.min(g.progress, g.target)}
                />
                <div className="mt-4 flex items-center gap-2">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    aria-label={`${g.title} ilerleme`}
                    className="w-24"
                    value={g.progress}
                    onChange={(e) => {
                      const progress = Number(e.target.value);
                      if (Number.isInteger(progress) && progress >= 0)
                        goalT.update.mutate({ id: g.id, progress });
                    }}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={goalT.update.isPending}
                    onClick={() => goalT.update.mutate({ id: g.id, progress: g.progress + 1 })}
                  >
                    <Plus className="mr-1 h-4 w-4" />1 {g.unit}
                  </Button>
                  {g.progress >= g.target && <Check className="h-5 w-5 text-chart-2" />}
                </div>
              </article>
            ))}
          </div>
          {!goals.length && (
            <p className="py-12 text-center text-muted-foreground">Henüz pratik hedefi yok</p>
          )}
        </TabsContent>
        <TabsContent value="credits">
          <form
            className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              transferT.insert.mutate(
                {
                  home_course: transfer.home_course.trim(),
                  host_course: transfer.host_course.trim(),
                  home_credits: Number(transfer.home_credits),
                  host_ects: Number(transfer.host_ects),
                },
                { onSuccess: () => setTransfer({ ...transfer, home_course: "", host_course: "" }) },
              );
            }}
          >
            <label className="space-y-2 text-sm">
              Bilkent dersi
              <Input
                required
                aria-label="Bilkent dersi"
                value={transfer.home_course}
                onChange={(e) => setTransfer({ ...transfer, home_course: e.target.value })}
              />
            </label>
            <label className="space-y-2 text-sm">
              Sciences Po dersi
              <Input
                required
                aria-label="Sciences Po dersi"
                value={transfer.host_course}
                onChange={(e) => setTransfer({ ...transfer, host_course: e.target.value })}
              />
            </label>
            <label className="space-y-2 text-sm">
              Bilkent kredisi
              <Input
                required
                type="number"
                min="0"
                step="0.5"
                aria-label="Bilkent kredisi"
                value={transfer.home_credits}
                onChange={(e) => setTransfer({ ...transfer, home_credits: e.target.value })}
              />
            </label>
            <label className="space-y-2 text-sm">
              Sciences Po ECTS
              <Input
                required
                type="number"
                min="0"
                step="0.5"
                aria-label="Sciences Po ECTS"
                value={transfer.host_ects}
                onChange={(e) => setTransfer({ ...transfer, host_ects: e.target.value })}
              />
            </label>
            <Button className="self-end" disabled={transferT.insert.isPending}>
              Eşleştirme ekle
            </Button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {["Bilkent", "Sciences Po", "Kredi", "ECTS", "Durum", ""].map((h, i) => (
                    <th className="p-3 font-medium" key={i}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {transfers.map((t) => (
                  <tr key={t.id} className="border-b">
                    <td className="p-3">{t.home_course}</td>
                    <td className="p-3">{t.host_course}</td>
                    <td className="p-3">{t.home_credits}</td>
                    <td className="p-3">{t.host_ects}</td>
                    <td className="p-3">
                      <Choice
                        label={`${t.home_course} onay durumu`}
                        value={t.status}
                        options={approvals}
                        onChange={(status) => transferT.update.mutate({ id: t.id, status })}
                      />
                    </td>
                    <td>
                      <DeleteButton
                        label={`${t.home_course} sil`}
                        onClick={() => transferT.remove.mutate(t.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!transfers.length && (
            <p className="py-12 text-center text-muted-foreground">Henüz ders eşleştirmesi yok</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
