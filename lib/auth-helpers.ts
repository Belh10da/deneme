/** Dev machine addresses, where Lovable's /~oauth broker does not exist. */
export const isLocalHost = (hostname: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(hostname);

/**
 * The reason a sign-in failed, as OAuth providers and Supabase put it in the return URL
 * (?error=…&error_description=… or the same in the #fragment). null when the URL has none.
 */
export function oauthError(search: string, hash: string): string | null {
  for (const part of [search, hash.replace(/^#/, "?")]) {
    const p = new URLSearchParams(part.replace(/^\?/, ""));
    const code = p.get("error");
    if (code) return p.get("error_description")?.replace(/\+/g, " ") || code;
  }
  return null;
}
