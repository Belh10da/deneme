import { createFileRoute, redirect } from "@tanstack/react-router";

// "Haftalık özet" now lives in Haftam as the "Geçen hafta" tab; old links and bookmarks land there.
export const Route = createFileRoute("/_authenticated/weekly")({
  beforeLoad: () => {
    throw redirect({ to: "/plan", search: { tab: "summary" }, replace: true });
  },
});
