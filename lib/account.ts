import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { demoUser, isDemo, setDemoMeta } from "@/lib/demo";

export const accountOptions = queryOptions({
  queryKey: ["account-profile"],
  staleTime: 60_000,
  queryFn: async () => {
    if (isDemo()) return demoUser();
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error("Oturum bulunamadı");
    return data.user;
  },
});
export function displayName(metadata: Record<string, unknown>) {
  const name = metadata["display_name"] ?? metadata["full_name"] ?? metadata["name"];
  return typeof name === "string" && name.trim()
    ? (name.trim().split(/\s+/)[0] ?? "Arkadaşım")
    : "Arkadaşım";
}

/** Small personal settings live in Auth user metadata (like the display name), not in a table. */
export async function saveUserMeta(patch: Record<string, unknown>) {
  if (isDemo()) return setDemoMeta(patch);
  const { error } = await supabase.auth.updateUser({ data: patch });
  if (error) throw error;
}

/** Paris departure date (YYYY-MM-DD) for the Sciences Po exchange, if set. */
export function parisDeparture(metadata: Record<string, unknown>) {
  const v = metadata["paris_departure"];
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
