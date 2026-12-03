import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listOptions, useTable } from "@/lib/db";
import { localDate } from "@/lib/dashboard";
import { addDaysIso } from "@/lib/planning";
import { TodoItem, bucketOf } from "@/components/TodoItem";
import { REPEAT_OPTIONS } from "@/lib/planning";

export const Route = createFileRoute("/_authenticated/todos")({
  head: () => pageMeta("Yapılacaklar", "Günlük görevlerini ve teslim tarihlerini takip et."),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(listOptions("todos", "due_date", true)),
  component: TodosPage,
});

const PRIORITY = { 1: "Yüksek", 2: "Normal", 3: "Düşük" } as Record<number, string>;

function TodosPage() {
  const { data: todos } = useSuspenseQuery(listOptions("todos", "due_date", true));
  const { insert } = useTable("todos");
  const today = localDate();
  const tomorrow = addDaysIso(today, 1);
  const [f, setF] = useState({ title: "", due_date: today, priority: 2, repeat: "none" });

  const visible = todos.filter((t) => !(t.done && t.due_date < today));
  const groups = [
    { key: "today", label: "Bugün" },
    { key: "tomorrow", label: "Yarın" },
    { key: "later", label: "Sonra" },
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Günlük" title="Yapılacaklar" />
      <form
        className="panel mb-6 flex flex-wrap gap-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.title) return;
          // Only send "repeat" when used, so plain tasks also work before the column exists.
          const { repeat, ...rest } = f;
          insert.mutate(repeat === "none" ? rest : f, {
            onSuccess: () => setF({ ...f, title: "" }),
          });
        }}
      >
        <Input
          className="min-w-48 flex-1"
          placeholder="Ne yapılacak?"
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
        />
        <Input
          type="date"
          className="w-auto"
          value={f.due_date}
          onChange={(e) => setF({ ...f, due_date: e.target.value })}
        />
        <select
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
          value={f.priority}
          onChange={(e) => setF({ ...f, priority: Number(e.target.value) })}
        >
          {Object.entries(PRIORITY).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Tekrar"
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
          value={f.repeat}
          onChange={(e) => setF({ ...f, repeat: e.target.value })}
        >
          {REPEAT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm">
          Ekle
        </Button>
      </form>

      {visible.length === 0 && <Empty>Liste boş. Güzel bir gün!</Empty>}
      <div className="space-y-6">
        {groups.map((g) => {
          const list = visible
            .filter((t) => bucketOf(t, today, tomorrow) === g.key)
            .sort((a, b) => Number(a.done) - Number(b.done) || a.priority - b.priority);
          if (!list.length) return null;
          return (
            <section key={g.key}>
              <p className="eyebrow mb-2">{g.label}</p>
              <ul className="space-y-2">
                {list.map((t) => (
                  <TodoItem key={t.id} t={t} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
