import { createFileRoute, redirect } from "@tanstack/react-router";

// Habits now live on "Rutinler", below the focus timer.
export const Route = createFileRoute("/_authenticated/habits")({
  beforeLoad: () => {
    throw redirect({ to: "/routines", hash: "habits", replace: true });
  },
});
