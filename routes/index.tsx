import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isDemo } from "@/lib/demo";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hub — Günün tek ekranda" },
      {
        name: "description",
        content:
          "Dersler, sınavlar, yapılacaklar, filmler, kitaplar ve haberler için kişisel panel.",
      },
      { property: "og:title", content: "Hub — Günün tek ekranda" },
      {
        property: "og:description",
        content:
          "Dersler, sınavlar, yapılacaklar, filmler, kitaplar ve haberler için kişisel panel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const navigate = useNavigate();
  useEffect(() => {
    if (isDemo()) {
      navigate({ to: "/today", replace: true });
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/today", replace: true });
    });
  }, [navigate]);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="eyebrow">Kişisel Hub</p>
      <h1 className="mt-4 text-5xl font-bold leading-[1.05] md:text-7xl">
        Günün,
        <br />
        <span className="text-primary">tek ekranda.</span>
      </h1>
      <p className="mt-6 max-w-xl text-lg text-muted-foreground">
        Ders programı, sınav takvimi, notlar, yapılacaklar, izlenecek filmler, okunacak kitaplar ve
        günlük haberler.
      </p>
      <div className="mt-10">
        <Button asChild size="lg">
          <Link to="/auth">Başla</Link>
        </Button>
      </div>
    </main>
  );
}
