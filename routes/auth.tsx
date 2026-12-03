import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { isLocalHost, oauthError } from "@/lib/auth-helpers";
import { demoAvailable, endDemo, startDemo } from "@/lib/demo";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Giriş — Hub" },
      { name: "description", content: "Kişisel Hub hesabına giriş yap veya kayıt ol." },
      { property: "og:title", content: "Giriş — Hub" },
      { property: "og:description", content: "Kişisel Hub hesabına giriş yap veya kayıt ol." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        endDemo();
        qc.clear();
        navigate({ to: "/today" });
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("E-postanı kontrol et, onay linkine tıkla.");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // A failed Google sign-in comes back to this page with the reason in the URL; show it once.
  useEffect(() => {
    const reason = oauthError(window.location.search, window.location.hash);
    if (!reason) return;
    toast.error(`Google ile giriş olmadı: ${reason}`);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function google() {
    // Lovable's Google sign-in runs through /~oauth on the published (lovable.app) site only;
    // on localhost that address does not exist and would end on a 404.
    if (isLocalHost(window.location.hostname)) {
      toast.error("Google ile giriş sadece yayınlanan adreste çalışır", {
        description: "Burada e-posta/şifre ya da demo girişini kullan.",
      });
      return;
    }
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error(String(result.error.message ?? result.error));
      return;
    }
    endDemo();
    if (result.redirected) return;
    qc.clear();
    navigate({ to: "/today" });
  }

  function demo() {
    startDemo();
    qc.clear();
    navigate({ to: "/today" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="panel w-full max-w-sm p-8">
        <p className="eyebrow">Hub</p>
        <h1 className="mt-2 text-3xl font-bold">
          {mode === "in" ? "Tekrar hoş geldin" : "Hesap oluştur"}
        </h1>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <Input
            type="email"
            placeholder="E-posta"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Şifre"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "in" ? "Giriş yap" : "Kayıt ol"}
          </Button>
        </form>
        <Button variant="secondary" className="mt-3 w-full" onClick={google}>
          Google ile devam et
        </Button>
        {demoAvailable && (
          <p className="mt-2 text-xs text-muted-foreground">
            Google girişi localhost'ta çalışmaz; yayınlanan adreste (lovable.app) çalışır.
          </p>
        )}
        {demoAvailable && (
          <div className="mt-3 rounded-lg border border-dashed border-border p-3">
            <Button variant="outline" className="w-full" onClick={demo}>
              Demo ile gir (geçici)
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Sadece localhost'ta görünür. Veriler bu tarayıcıda saklanır, hesabına gitmez.
            </p>
          </div>
        )}
        <button
          className="mt-6 w-full text-sm text-muted-foreground hover:text-foreground"
          onClick={() => setMode(mode === "in" ? "up" : "in")}
        >
          {mode === "in" ? "Hesabın yok mu? Kayıt ol" : "Zaten hesabın var mı? Giriş yap"}
        </button>
      </div>
    </main>
  );
}
