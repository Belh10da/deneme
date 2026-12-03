import { createFileRoute } from "@tanstack/react-router";
import { EmbeddedPage } from "@/components/EmbeddedPage";
import { pageMeta } from "@/lib/page-meta";

// The recomp plan is a self-contained page (public/spor). Its ticks and measurements stay in this
// browser's storage, so each device keeps its own.
export const Route = createFileRoute("/_authenticated/spor")({
  head: () => pageMeta("Spor", "12 haftalık recomp planı: antrenman, postür, beslenme ve takip."),
  component: () => <EmbeddedPage src="/spor/index.html" title="Recomp planı" />,
});
