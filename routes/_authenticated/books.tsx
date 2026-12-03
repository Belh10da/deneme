import { createFileRoute, redirect } from "@tanstack/react-router";

// Books are now a tab of Kütüphane (/library?tab=books).
export const Route = createFileRoute("/_authenticated/books")({
  beforeLoad: () => {
    throw redirect({ to: "/library", search: { tab: "books" }, replace: true });
  },
});
