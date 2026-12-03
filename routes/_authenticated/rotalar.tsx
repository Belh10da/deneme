import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EmbeddedPage } from "@/components/EmbeddedPage";
import { Button } from "@/components/ui/button";
import { listItems, removeItem, saveItem, seedTripsOnce } from "@/lib/erasmus-store";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/rotalar")({
  head: () =>
    pageMeta(
      "Erasmus rotaları",
      "Paris çıkışlı gezi planları, şehir rehberleri, dönem takvimi, Cep Fransızcası ve Paris bütçesi.",
    ),
  component: RoutesPage,
});

declare global {
  interface Window {
    /** Read by public/erasmus/index.html (same origin) in place of the artifact database. */
    __hubErasmus?: {
      list: typeof listItems;
      save: typeof saveItem;
      remove: typeof removeItem;
    };
  }
}

/**
 * Hosts the Erasmus routes page (exported from a Claude artifact). Before the page loads, the
 * storage bridge is installed and, on an account's first visit, the four exported trips are copied in.
 */
function RoutesPage() {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  // /rotalar#paris opens the page on its Paris budget tab, and so on.
  const [hash] = useState(() => (typeof window === "undefined" ? "" : window.location.hash));

  useEffect(() => {
    window.__hubErasmus = { list: listItems, save: saveItem, remove: removeItem };
    let alive = true;
    (async () => {
      try {
        const content = (await fetch("/erasmus/content.json").then((r) => r.json())) as {
          seedTrips?: Record<string, unknown>[];
        };
        const added = await seedTripsOnce(content.seedTrips ?? []);
        if (added) toast.success(`${added} gezin Claude'daki rotalardan aktarıldı`);
        if (alive) setState("ready");
      } catch {
        if (alive) setState("error");
      }
    })();
    return () => {
      alive = false;
      delete window.__hubErasmus;
    };
  }, []);

  if (state === "error")
    return (
      <div className="max-w-xl py-10">
        <h1 className="text-2xl font-bold">Erasmus rotaları</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Gezilerin kaydedileceği tablo veritabanında henüz yok. VERITABANI.md'deki güncellemeyi
          (0008 dahil) Lovable'da çalıştırınca bu sayfa açılır. Rehberler ve öneriler hazır
          bekliyor.
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Tekrar dene
          </Button>
          <Button asChild variant="ghost">
            <Link to="/sciences-po">Sciences Po'ya dön</Link>
          </Button>
        </div>
      </div>
    );
  if (state === "loading")
    return <p className="py-10 text-sm text-muted-foreground">Rotalar yükleniyor…</p>;
  return <EmbeddedPage src={`/erasmus/index.html${hash}`} title="Erasmus rotaları" />;
}
