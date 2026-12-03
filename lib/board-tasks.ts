// The Sciences Po "Süreç panosu" was removed: official steps live in the Erasmus checklist and
// personal ones in Yapılacaklar. Open board tasks are copied to the to-do list once per account
// (user metadata `exchange_tasks_moved`); the old rows are left untouched, nothing is deleted.
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { accountOptions, saveUserMeta } from "@/lib/account";
import { insertReturning } from "@/lib/db";
import { localDate } from "@/lib/timezone";

type BoardTask = { title: string; status: string; due_date: string | null; category: string };

/** Open tasks as to-dos: undated ones land on today, the category goes in front of the title. */
export function boardTasksToTodos(tasks: BoardTask[], today: string) {
  return tasks
    .filter((t) => t.status !== "done" && t.title.trim())
    .map((t) => ({
      title: `Sciences Po · ${t.category}: ${t.title.trim()}`,
      due_date: t.due_date ?? today,
    }));
}

let running = false;

export function useMoveBoardTasks(tasks: BoardTask[], metadata: Record<string, unknown>) {
  const qc = useQueryClient();
  const moved = metadata["exchange_tasks_moved"] === true;
  useEffect(() => {
    if (moved || running) return;
    const todos = boardTasksToTodos(tasks, localDate());
    running = true;
    (async () => {
      try {
        for (const t of todos) await insertReturning("todos", t);
        await saveUserMeta({ exchange_tasks_moved: true });
        await qc.invalidateQueries({ queryKey: accountOptions.queryKey });
        await qc.invalidateQueries({ queryKey: ["todos"] });
        if (todos.length)
          toast.success(`Süreç panosundaki ${todos.length} açık görev Yapılacaklar'a taşındı`);
      } catch {
        toast.error("Panodaki görevler taşınamadı; sayfayı yenileyince tekrar denenecek");
      } finally {
        running = false;
      }
    })();
  }, [moved, tasks, qc]);
}
