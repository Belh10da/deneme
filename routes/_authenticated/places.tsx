import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import {
  Check,
  ExternalLink,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Plus,
  Star,
} from "lucide-react";
import { PlacesMap } from "@/components/PlacesMap";
import { ParisSuggestionsButton } from "@/components/PlaceSuggestions";
import { geocodePlace } from "@/lib/places.functions";
import { toast } from "sonner";
import { PageHeader, Empty } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Choice, DeleteButton } from "@/components/ModuleUI";
import { insertReturning, listOptions, useTable, type Row } from "@/lib/db";

type Place = Row<"places">;
import { matches } from "@/lib/catalog";
import { CITY_SUGGESTIONS, PLACE_CATEGORIES, mapsLink, parseMapsUrl } from "@/lib/places";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/_authenticated/places")({
  head: () =>
    pageMeta(
      "Mekanlar",
      "Gitmek istediğin ve gittiğin kafeler, restoranlar, müzeler ve diğer yerler.",
    ),
  loader: ({ context }) => context.queryClient.ensureQueryData(listOptions("places")),
  component: PlacesPage,
});

const empty = { name: "", category: "Kafe", city: "", maps: "", note: "" };

function PlacesPage() {
  const { data: places } = useSuspenseQuery(listOptions("places"));
  const { insert, update, remove } = useTable("places");
  const [f, setF] = useState(empty);
  const [cat, setCat] = useState("Tümü");
  const [city, setCity] = useState("Tümü");
  const [state, setState] = useState<"all" | "todo" | "visited">("all");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"list" | "map">("list");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [locating, setLocating] = useState<string | null>(null);
  const qc = useQueryClient();
  const geoFn = useServerFn(geocodePlace);

  /** Finds coordinates from name + city (OpenStreetMap) for places added without a Maps link. */
  async function locate(
    p: { id: string; name: string; city: string | null; address: string | null },
    quiet = false,
  ) {
    setLocating(p.id);
    try {
      const hit = await geoFn({ data: { name: p.name, city: p.city } });
      if (!hit) {
        if (!quiet)
          toast.error(
            `"${p.name}" haritada bulunamadı. Google Haritalar linkini ekleyerek deneyebilirsin.`,
          );
        return false;
      }
      await update.mutateAsync({
        id: p.id,
        lat: hit.lat,
        lng: hit.lng,
        address: p.address ?? hit.label,
      });
      if (!quiet) toast.success("Konum bulundu", { description: hit.label });
      return true;
    } catch (e) {
      if (!quiet) toast.error(e instanceof Error ? e.message : "Konum bulunamadı");
      return false;
    } finally {
      setLocating(null);
    }
  }
  async function locateAll(list: Place[]) {
    let found = 0;
    for (const p of list) if (await locate(p, true)) found++;
    toast(`${found}/${list.length} mekanın konumu bulundu`);
  }

  const cities = [...new Set(places.map((p) => p.city).filter((c): c is string => !!c))].sort(
    (a, b) => a.localeCompare(b, "tr"),
  );
  // Ankara and Paris are always offered: the two cities of this year.
  const cityTabs = ["Tümü", ...new Set(["Ankara", "Paris", ...cities])];
  const shown = places.filter(
    (p) =>
      (cat === "Tümü" || p.category === cat) &&
      (city === "Tümü" || p.city === city) &&
      (state === "all" || (state === "visited") === p.visited) &&
      matches(q, p.name, p.note, p.address, p.city, p.category),
  );
  const counts = Object.fromEntries(
    PLACE_CATEGORIES.map((c) => [c, places.filter((p) => p.category === c).length]),
  );

  function onMapsChange(value: string) {
    const parsed = parseMapsUrl(value);
    setF((v) => ({ ...v, maps: value, name: v.name || parsed?.name || "" }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = f.maps.trim() ? parseMapsUrl(f.maps) : null;
    if (f.maps.trim() && !parsed) {
      toast.error("Bu bir Google Haritalar bağlantısı değil");
      return;
    }
    const name = f.name.trim() || parsed?.name || "";
    if (!name) {
      toast.error("Mekanın adını yaz");
      return;
    }
    void (async () => {
      try {
        const row = await insertReturning("places", {
          name,
          category: f.category,
          // Empty city while a city tab is open: the place belongs to that city.
          city: f.city.trim() || (city !== "Tümü" ? city : null),
          note: f.note.trim() || null,
          maps_url: parsed?.url ?? null,
          lat: parsed?.lat ?? null,
          lng: parsed?.lng ?? null,
        });
        setF({ ...empty, category: f.category, city: f.city });
        await qc.invalidateQueries({ queryKey: ["places"] });
        // No coordinates in the link (or no link): look the place up so it shows on the map.
        if (row.lat == null) await locate(row, true);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Mekan eklenemedi");
      }
    })();
  }

  const unplaced = shown.filter((p) => p.lat == null || p.lng == null);

  return (
    <div className="max-w-6xl">
      <PageHeader
        eyebrow="Keşif"
        title="Mekanlar"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ParisSuggestionsButton
              saved={places}
              onAdded={(rows) => {
                setCity("Paris");
                void locateAll(rows);
              }}
            />
            <div
              className="flex rounded-lg bg-secondary p-0.5 text-sm"
              role="group"
              aria-label="Görünüm"
            >
              {(
                [
                  ["list", "Liste", List],
                  ["map", "Harita", MapIcon],
                ] as const
              ).map(([k, l, Icon]) => (
                <button
                  key={k}
                  aria-pressed={view === k}
                  onClick={() => setView(k)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 ${view === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}
                >
                  <Icon className="h-4 w-4" />
                  {l}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div
        className="mb-5 flex gap-5 border-b border-border text-sm"
        role="tablist"
        aria-label="Şehir"
      >
        {cityTabs.map((c) => {
          const n = c === "Tümü" ? places.length : places.filter((p) => p.city === c).length;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={city === c}
              onClick={() => setCity(c)}
              className={`-mb-px border-b-2 pb-2 ${city === c ? "border-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {c}
              <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{n}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={submit} className="panel mb-6 space-y-2 p-4">
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Google Haritalar bağlantısı"
            placeholder="Google Haritalar linki (isteğe bağlı, adı otomatik doldurur)"
            className="min-w-64 flex-[2]"
            value={f.maps}
            onChange={(e) => onMapsChange(e.target.value)}
          />
          <Input
            aria-label="Mekan adı"
            placeholder="Mekan adı"
            className="min-w-48 flex-1"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Choice
            label="Kategori"
            value={f.category}
            options={PLACE_CATEGORIES}
            onChange={(category) => setF({ ...f, category })}
            className="w-48"
          />
          <Input
            aria-label="Şehir"
            list="place-cities"
            placeholder={city !== "Tümü" ? city : "Şehir"}
            className="w-36"
            value={f.city}
            onChange={(e) => setF({ ...f, city: e.target.value })}
          />
          <datalist id="place-cities">
            {[...new Set([...CITY_SUGGESTIONS, ...cities])].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <Input
            aria-label="Not"
            placeholder="Not (ör. brunch'ı güzel, hafta içi sakin)"
            className="min-w-48 flex-1"
            value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })}
          />
          <Button disabled={insert.isPending}>
            <Plus className="mr-1 h-4 w-4" />
            Ekle
          </Button>
        </div>
      </form>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {["Tümü", ...PLACE_CATEGORIES].map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`rounded-md px-2.5 py-1 text-xs ${cat === c ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
          >
            {c}
            {c !== "Tümü" && counts[c] ? ` · ${counts[c]}` : ""}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input
          aria-label="Mekanlarda ara"
          placeholder="Ara"
          className="w-full sm:w-56"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex rounded-lg bg-secondary p-0.5 text-sm" role="group" aria-label="Durum">
          {(
            [
              ["all", "Hepsi"],
              ["todo", "Gidilecek"],
              ["visited", "Gittiklerim"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              aria-pressed={state === k}
              onClick={() => setState(k)}
              className={`rounded-md px-3 py-1 ${state === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {!places.length && (
        <Empty>
          Gitmek istediğin kafeleri, restoranları, müzeleri ekle. Google Haritalar linkini
          yapıştırırsan adı ve konumu kendisi alır.
        </Empty>
      )}
      {places.length > 0 && !shown.length && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Bu filtrelere uyan mekan yok.
        </p>
      )}
      {view === "map" && places.length > 0 && (
        <div className="mb-6">
          <PlacesMap places={shown} focusId={focusId} />
          <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
              Gidilecek
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-chart-2" />
              Gittiklerim
            </span>
            {unplaced.length > 0 && (
              <>
                <span>· {unplaced.length} mekanın konumu yok</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  disabled={locating !== null}
                  onClick={() => void locateAll(unplaced)}
                >
                  <LocateFixed className="mr-1 h-3 w-3" />
                  {locating ? "Aranıyor…" : "Konumlarını bul"}
                </Button>
              </>
            )}
          </p>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => (
          <li key={p.id} className="group panel flex flex-col gap-1.5 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold leading-tight">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {p.category}
                  {p.city ? ` · ${p.city}` : ""}
                </p>
              </div>
              <div className="opacity-0 group-hover:opacity-100">
                <DeleteButton label={`${p.name} sil`} onClick={() => remove.mutate(p.id)} />
              </div>
            </div>
            {p.note && <p className="text-sm text-muted-foreground">{p.note}</p>}
            {p.visited && (
              <div className="flex" aria-label="Puan">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => update.mutate({ id: p.id, rating: p.rating === n ? null : n })}
                    aria-label={`${n} yıldız`}
                  >
                    <Star
                      className={`h-4 w-4 ${(p.rating ?? 0) >= n ? "fill-primary text-primary" : "text-muted-foreground"}`}
                    />
                  </button>
                ))}
              </div>
            )}
            <div className="mt-auto flex items-center gap-2 pt-2">
              <Button
                size="sm"
                variant={p.visited ? "ghost" : "secondary"}
                onClick={() =>
                  update.mutate({
                    id: p.id,
                    visited: !p.visited,
                    ...(p.visited ? { rating: null } : {}),
                  })
                }
              >
                {p.visited ? (
                  <>
                    <Check className="mr-1 h-3 w-3 text-chart-2" />
                    Gittim
                  </>
                ) : (
                  "Gittim olarak işaretle"
                )}
              </Button>
              {p.lat != null && p.lng != null ? (
                <button
                  type="button"
                  title="Haritada göster"
                  aria-label={`${p.name} haritada göster`}
                  onClick={() => {
                    setView("map");
                    setFocusId(null);
                    setTimeout(() => setFocusId(p.id), 50);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-muted-foreground hover:text-primary"
                >
                  <MapPin className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  title="Konumu bul"
                  aria-label={`${p.name} konumunu bul`}
                  disabled={locating !== null}
                  onClick={() => void locate(p)}
                  className="text-muted-foreground hover:text-primary disabled:opacity-50"
                >
                  <LocateFixed className={`h-4 w-4 ${locating === p.id ? "animate-pulse" : ""}`} />
                </button>
              )}
              <a
                href={mapsLink(p)}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
              >
                {p.maps_url ? "Haritalar'da aç" : "Haritalar'da ara"}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
