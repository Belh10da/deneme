import { createFileRoute, redirect } from "@tanstack/react-router";

// Films are now a tab of Kütüphane (/library).
export const Route = createFileRoute("/_authenticated/movies")({
  beforeLoad: () => {
    throw redirect({ to: "/library", replace: true });
  },
});
