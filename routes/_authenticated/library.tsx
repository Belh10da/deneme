import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MoviesPanel } from "@/components/MoviesPanel";
import { BooksPanel } from "@/components/BooksPanel";
import { listOptions } from "@/lib/db";
import { pageMeta } from "@/lib/page-meta";

type LibraryTab = "movies" | "books";

export const Route = createFileRoute("/_authenticated/library")({
  head: () =>
    pageMeta(
      "Kütüphane",
      "İzleme ve okuma listelerin, yıllık hedeflerin, alıntıların ve öneriler.",
    ),
  validateSearch: (search: Record<string, unknown>): { tab?: LibraryTab } =>
    search["tab"] === "books" ? { tab: "books" } : {},
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(listOptions("movies")),
      context.queryClient.ensureQueryData(listOptions("books")),
      context.queryClient.ensureQueryData(listOptions("book_quotes")),
    ]),
  component: LibraryPage,
});

function LibraryPage() {
  const { tab = "movies" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <div className="max-w-6xl">
      <PageHeader eyebrow="Liste" title="Kütüphane" />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          void navigate({ search: v === "books" ? { tab: "books" } : {}, replace: true })
        }
      >
        <TabsList className="mb-6">
          <TabsTrigger value="movies">Filmler & diziler</TabsTrigger>
          <TabsTrigger value="books">Kitaplar</TabsTrigger>
        </TabsList>
        <TabsContent value="movies">
          <MoviesPanel />
        </TabsContent>
        <TabsContent value="books">
          <BooksPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
