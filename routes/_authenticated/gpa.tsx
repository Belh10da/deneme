import { createFileRoute, redirect } from "@tanstack/react-router";

// GPA is now the "Notlarım" tab of Dersler (/schedule).
export const Route = createFileRoute("/_authenticated/gpa")({
  beforeLoad: () => {
    throw redirect({ to: "/schedule", search: { tab: "gpa" }, replace: true });
  },
});
