import { pageMeta } from "@/lib/page-meta";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { colorOf, listOptions, useTable } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/notes")({
  head: () => pageMeta("Ders Notları", "Ders notlarını düzenle ve derslere göre bul."),
  validateSearch: (search: Record<string, unknown>): { note?: string } =>
    typeof search["note"] === "string" ? { note: search["note"] } : {},
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("notes", "updated_at")),
      context.queryClient.ensureQueryData(listOptions("courses", "code", true)),
    ]),
  component: NotesPage,
});

function NotesPage() {
  const { note } = Route.useSearch();
  const { data: notes } = useSuspenseQuery(listOptions("notes", "updated_at"));
  const { data: courses } = useSuspenseQuery(listOptions("courses", "code", true));
  const { insert, update, remove } = useTable("notes");
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState<string | null>(note ?? notes[0]?.id ?? null);
  useEffect(() => {
    if (note) setActiveId(note);
  }, [note]);
  const active = notes.find((n) => n.id === activeId) ?? null;
  const [draft, setDraft] = useState({ title: "", content: "" });
  const byId = Object.fromEntries(courses.map((x) => [x.id, x]));

  useEffect(() => {
    setDraft({ title: active?.title ?? "", content: active?.content ?? "" });
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = notes.filter(
    (n) =>
      (!filter || n.course_id === filter) &&
      (!q || (n.title + n.content).toLowerCase().includes(q.toLowerCase())),
  );

  function save() {
    if (!active) return;
    if (draft.title === active.title && draft.content === active.content) return;
    update.mutate({ id: active.id, ...draft, updated_at: new Date().toISOString() });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Ders"
        title="Notlar"
        action={
          <Button
            size="sm"
            onClick={() => insert.mutate({ title: "Yeni not", course_id: filter || null })}
          >
            <Plus /> Yeni not
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="space-y-3">
          <Input placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setFilter("")}
              className={`rounded-md px-2.5 py-1 text-xs ${!filter ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
            >
              Tümü
            </button>
            {courses.map((c) => (
              <button
                key={c.id}
                onClick={() => setFilter(c.id)}
                className={`rounded-md px-2.5 py-1 text-xs ${filter === c.id ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
              >
                {c.code}
              </button>
            ))}
          </div>
          <ul className="space-y-1">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => setActiveId(n.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left ${n.id === activeId ? "bg-accent" : "hover:bg-secondary"}`}
                >
                  <p className="truncate text-sm font-medium">{n.title}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    {n.course_id && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${colorOf(byId[n.course_id]?.color)}`}
                      />
                    )}
                    {n.course_id ? byId[n.course_id]?.code : "Genel"} ·{" "}
                    {new Date(n.updated_at).toLocaleDateString("tr-TR")}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {!list.length && <Empty>Not yok.</Empty>}
        </div>

        {active ? (
          <div className="panel flex min-h-[60vh] flex-col p-5">
            <div className="flex items-center gap-2">
              <Input
                className="border-none px-0 font-display text-2xl font-bold shadow-none focus-visible:ring-0"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                onBlur={save}
              />
              <select
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
                value={active.course_id ?? ""}
                onChange={(e) =>
                  update.mutate({ id: active.id, course_id: e.target.value || null })
                }
              >
                <option value="">Genel</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => {
                  remove.mutate(active.id);
                  setActiveId(null);
                }}
                aria-label="Notu sil"
              >
                <Trash2 />
              </Button>
            </div>
            <Textarea
              className="mt-3 flex-1 resize-none border-none px-0 text-base leading-relaxed shadow-none focus-visible:ring-0"
              placeholder="Yazmaya başla…"
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              onBlur={save}
            />
            <p className="text-xs text-muted-foreground">Alandan çıkınca otomatik kaydedilir.</p>
          </div>
        ) : (
          <Empty>Soldan bir not seç ya da yeni not oluştur.</Empty>
        )}
      </div>
    </div>
  );
}
