import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Clock, Download, Save, Sun, Moon } from "lucide-react";
import {
  TIME_ZONES,
  localDate,
  localTime,
  setTimeZoneSetting,
  timeZone,
  timeZoneSetting,
  type TimeZoneSetting,
} from "@/lib/timezone";
import { ALL_TABLES, listOptions } from "@/lib/db";
import { downloadFile } from "@/lib/export";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accountOptions, displayName, saveUserMeta } from "@/lib/account";
import { pageMeta } from "@/lib/page-meta";
import { supabase } from "@/integrations/supabase/client";
import { isDemo, setDemoName } from "@/lib/demo";
import { useTheme } from "@/components/ThemeProvider";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () =>
    pageMeta("Ayarlar", "Hub hesabının görünen adını ve açık veya koyu tema tercihini düzenle."),
  loader: ({ context }) => context.queryClient.ensureQueryData(accountOptions),
  component: SettingsPage,
});
function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { data: user } = useSuspenseQuery(accountOptions);
  const [name, setName] = useState<string>(() => {
    const stored = user.user_metadata["display_name"];
    const fallback = displayName(user.user_metadata);
    return typeof stored === "string" ? stored : fallback === "Arkadaşım" ? "" : fallback;
  });
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      if (isDemo()) return setDemoName(name.trim());
      const { error } = await supabase.auth.updateUser({ data: { display_name: name.trim() } });
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: accountOptions.queryKey });
      toast.success("Görünen ad kaydedildi");
    },
    onError: () => toast.error("Ad kaydedilemedi. Tekrar dene."),
  });
  const [tz, setTz] = useState(timeZoneSetting());
  const saveTz = useMutation({
    mutationFn: async (id: TimeZoneSetting) => {
      await saveUserMeta({ time_zone: id });
      setTimeZoneSetting(id);
    },
    // Dates are computed at render time across the app; a reload applies the new zone everywhere.
    onSuccess: (_, id) => {
      setTz(id);
      toast.success("Saat dilimi kaydedildi");
      setTimeout(() => window.location.reload(), 600);
    },
    onError: () => toast.error("Saat dilimi kaydedilemedi"),
  });
  const backup = useMutation({
    mutationFn: async () => {
      const data: Record<string, unknown[]> = {};
      for (const t of ALL_TABLES) data[t] = await qc.fetchQuery(listOptions(t));
      const stamp = new Date().toISOString().slice(0, 10);
      downloadFile(
        `hub-yedek-${stamp}.json`,
        JSON.stringify(
          { exported_at: new Date().toISOString(), demo: isDemo(), tables: data },
          null,
          2,
        ),
        "application/json",
      );
      return Object.values(data).reduce((s, rows) => s + rows.length, 0);
    },
    onSuccess: (n) => toast.success(`${n} kayıt indirildi`),
    onError: () => toast.error("Yedek alınamadı. Tekrar dene."),
  });
  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Hesabım" title="Ayarlar" />
      <section className="border-t py-6" aria-labelledby="theme-title">
        <h2 id="theme-title" className="mb-3 text-sm font-medium">
          Görünüm
        </h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tema seçimi">
          <Button
            type="button"
            variant={theme === "light" ? "default" : "outline"}
            aria-pressed={theme === "light"}
            onClick={() => setTheme("light")}
          >
            <Sun />
            Açık tema
          </Button>
          <Button
            type="button"
            variant={theme === "dark" ? "default" : "outline"}
            aria-pressed={theme === "dark"}
            onClick={() => setTheme("dark")}
          >
            <Moon />
            Koyu tema
          </Button>
        </div>
      </section>
      <section className="border-t py-6" aria-labelledby="tz-title">
        <h2 id="tz-title" className="mb-1 text-sm font-medium">
          Saat dilimi
        </h2>
        <p className="mb-3 text-xs text-muted-foreground">
          "Bugün", geri sayımlar, şu anki ders ve günlük kayıtlar bu saate göre hesaplanır. Paris'e
          gidince "Paris" ya da "Cihazın saati"ni seç.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Saat dilimi">
          {TIME_ZONES.map((z) => (
            <Button
              key={z.id}
              type="button"
              variant={tz === z.id ? "default" : "outline"}
              aria-pressed={tz === z.id}
              disabled={saveTz.isPending}
              onClick={() => tz !== z.id && saveTz.mutate(z.id)}
            >
              <Clock />
              {z.label}
            </Button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Şu an: {localTime()} · {localDate()} ({timeZone()})
        </p>
      </section>
      <form
        className="space-y-5 border-t pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save.mutate();
        }}
      >
        <label className="block space-y-2 text-sm font-medium">
          Görünen ad
          <Input
            aria-label="Görünen ad"
            required
            maxLength={60}
            autoComplete="given-name"
            placeholder="Onur"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <Button disabled={save.isPending || !name.trim()}>
          <Save className="mr-2 h-4 w-4" />
          Kaydet
        </Button>
      </form>
      <section className="mt-6 space-y-3 border-t pt-6" aria-labelledby="backup-title">
        <h2 id="backup-title" className="text-sm font-medium">
          Veri yedeği
        </h2>
        <p className="text-sm text-muted-foreground">
          Dersler, notlar, görevler, finans ve diğer tüm kayıtlarını tek bir JSON dosyası olarak
          indir.{isDemo() && " Demo modundasın: bu tarayıcıdaki demo verisi indirilir."}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={backup.isPending}
          onClick={() => backup.mutate()}
        >
          <Download className="mr-2 h-4 w-4" />
          {backup.isPending ? "Hazırlanıyor…" : "Tüm verilerimi indir"}
        </Button>
      </section>
    </div>
  );
}
