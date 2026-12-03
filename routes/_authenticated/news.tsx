import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AllNews, NewsBrief, NewsSources } from "@/components/NewsBrief";
import { listOptions } from "@/lib/db";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/news")({
  head: () =>
    pageMeta(
      "Haberler",
      "Dünya siyaseti, dış politika, Türkiye iç siyaseti ve teknoloji: günün özeti ve tüm haberler.",
    ),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(listOptions("data_sources", "created_at", true)),
  component: NewsPage,
});

function NewsPage() {
  return (
    <div className="max-w-6xl">
      <PageHeader eyebrow="Dünya" title="Haberler" />
      <Tabs defaultValue="brief">
        <TabsList className="mb-5">
          <TabsTrigger value="brief">Günün özeti</TabsTrigger>
          <TabsTrigger value="all">Tüm haberler</TabsTrigger>
        </TabsList>
        <TabsContent value="brief">
          <NewsBrief />
        </TabsContent>
        <TabsContent value="all" className="max-w-4xl">
          <AllNews />
        </TabsContent>
      </Tabs>
      <NewsSources />
    </div>
  );
}
