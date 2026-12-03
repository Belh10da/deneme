import { createFileRoute, redirect } from "@tanstack/react-router";

// The month calendar is now the "Ay" tab of Haftam (/plan).
export const Route = createFileRoute("/_authenticated/calendar")({
  beforeLoad: () => {
    throw redirect({ to: "/plan", search: { tab: "month" }, replace: true });
  },
});
