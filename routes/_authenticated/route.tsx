import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { TIME_ZONES, setTimeZoneSetting, timeZoneSetting } from "@/lib/timezone";
import { LogOut, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { accountOptions } from "@/lib/account";
import { endDemo, isDemo } from "@/lib/demo";
import { NAV, NAV_GROUPS, toneColor, toneOf } from "@/lib/navigation";
import { SidebarAccountLinks, SidebarNav } from "@/components/SidebarNav";
import { QuickSearch } from "@/components/QuickSearch";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.fetchQuery(accountOptions).catch(() => null);
    if (!user) throw redirect({ to: "/auth" });
    return { user };
  },
  component: Shell,
});

// Phone bottom bar: the pages used most day to day; everything else is under "Menü".
const MOBILE_PRIMARY: string[] = ["/today", "/plan", "/todos", "/rotalar"];
const MOBILE_LABEL: Record<string, string> = { "/rotalar": "Rotalar" };

function Shell() {
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const path = useRouterState({ select: (state) => state.location.pathname });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  // Follow the time zone saved on the account (set on another device); remount pages if it changed.
  const account = useQuery(accountOptions);
  const [tz, setTz] = useState(timeZoneSetting());
  useEffect(() => {
    if (setTimeZoneSetting(account.data?.user_metadata?.["time_zone"])) setTz(timeZoneSetting());
  }, [account.data]);
  const tzLabel = tz === "Europe/Istanbul" ? null : TIME_ZONES.find((z) => z.id === tz)?.label;
  async function signOut() {
    setMenuOpen(false);
    await qc.cancelQueries();
    qc.clear();
    if (isDemo()) endDemo();
    else await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen md:flex">
      {pending && (
        <div
          role="status"
          aria-label="Sayfa açılıyor"
          className="fixed inset-x-0 top-0 z-50 h-1 bg-primary"
        />
      )}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 md:flex md:sticky md:top-0 md:h-screen">
        <Link to="/today" className="px-3 pb-2 pt-3 font-display text-2xl font-bold">
          hub<span className="text-primary">.</span>
        </Link>
        <SidebarNav />
        <div className="mt-3 flex flex-col gap-0.5 border-t border-sidebar-border pt-3">
          <SidebarAccountLinks />
          <button
            type="button"
            onClick={signOut}
            className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="h-4 w-4" /> Çıkış
          </button>
        </div>
      </aside>

      <main
        className="min-w-0 flex-1 px-4 pb-24 pt-6 md:px-10 md:pb-10 md:pt-10"
        style={{ "--tone": toneColor(toneOf(path)) } as React.CSSProperties}
      >
        <div className="mb-4 flex items-center justify-end gap-3">
          {tzLabel && (
            <Link
              to="/settings"
              className="text-xs text-muted-foreground hover:text-foreground"
              title="Saat dilimi (Ayarlar'dan değiştirilebilir)"
            >
              {tzLabel} saati
            </Link>
          )}
          {isDemo() && (
            <span
              className="text-xs text-muted-foreground"
              title="Veriler sadece bu tarayıcıda saklanır"
            >
              Demo modu · yerel veri
            </span>
          )}
          <QuickSearch />
        </div>
        <Outlet key={tz} />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-sidebar-border bg-sidebar px-2 py-1.5 md:hidden">
        {NAV.filter(({ to }) => MOBILE_PRIMARY.includes(to)).map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            style={{ "--tone": toneColor(toneOf(to)) } as React.CSSProperties}
            className="flex flex-col items-center gap-0.5 rounded-lg p-1.5 text-[10px] text-muted-foreground"
            activeProps={{ className: "!text-[var(--tone)]" }}
          >
            <Icon className="h-5 w-5" />
            {MOBILE_LABEL[to] ?? label}
          </Link>
        ))}
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger className="flex flex-col items-center gap-0.5 rounded-lg p-1.5 text-[10px] text-muted-foreground">
            <Menu className="h-5 w-5" />
            Menü
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
            <SheetTitle className="mb-2">Tüm sayfalar</SheetTitle>
            {[...NAV_GROUPS, { id: "account", label: "Hesap" } as const].map((g) => (
              <section key={g.id} className="mt-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">{g.label}</p>
                <div className="grid grid-cols-3 gap-2">
                  {NAV.filter((n) => n.group === g.id).map(({ to, label, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setMenuOpen(false)}
                      style={{ "--tone": toneColor(toneOf(to)) } as React.CSSProperties}
                      className="flex flex-col items-center gap-1.5 rounded-md bg-secondary p-3 text-center text-xs"
                      activeProps={{ className: "text-[var(--tone)] ring-1 ring-[var(--tone)]" }}
                    >
                      <Icon className="h-5 w-5" />
                      {label}
                    </Link>
                  ))}
                </div>
              </section>
            ))}
            <Button variant="ghost" onClick={signOut} className="mt-4 w-full text-muted-foreground">
              <LogOut className="h-4 w-4" /> Çıkış
            </Button>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
}
