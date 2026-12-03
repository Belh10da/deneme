import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { FocusTimer } from "@/components/FocusTimer";
import { HabitsBoard } from "@/components/HabitsBoard";
import { listOptions } from "@/lib/db";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/routines")({
  head: () =>
    pageMeta("Rutinler", "Odak sayacı, çalışma süreleri, alışkanlıklar ve devamlılık serileri."),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("study_sessions")),
      context.queryClient.ensureQueryData(listOptions("courses", "code", true)),
      context.queryClient.ensureQueryData(listOptions("habits", "created_at", true)),
      context.queryClient.ensureQueryData(listOptions("habit_logs", "date")),
    ]),
  component: RoutinesPage,
});

function RoutinesPage() {
  return (
    <div className="max-w-6xl">
      <PageHeader eyebrow="Odak ve alışkanlıklar" title="Rutinler" />
      <section aria-labelledby="focus-heading">
        <h2 id="focus-heading" className="sr-only">
          Odak sayacı
        </h2>
        <FocusTimer />
      </section>
      <section id="habits" aria-labelledby="habits-heading" className="mt-10 scroll-mt-6">
        <h2 id="habits-heading" className="mb-4 text-xl font-semibold">
          Alışkanlıklar
        </h2>
        <HabitsBoard />
      </section>
    </div>
  );
}
