import { createFileRoute, redirect } from "@tanstack/react-router";

// The focus timer now lives on "Rutinler" together with the habits.
export const Route = createFileRoute("/_authenticated/focus")({
  beforeLoad: () => {
    throw redirect({ to: "/routines", replace: true });
  },
});
