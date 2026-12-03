<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Navigation uses intent preloading with Query-owned freshness, a short cached verified account query, and table mutation invalidation. Why: remove duplicate blocking requests without bypassing RLS or sign-out cache clearing.
- Quick search shares navigation definitions and weekly summaries derive from existing owner-scoped records using the hub's time zone dates. Why: avoid duplicate menus and misleading completion-time claims.
- Theme state is shared through a root provider, persisted in browser storage, and expressed through global semantic tokens. Why: every page and control switches consistently without changing personal data.
- Signed-in pages live under `src/routes/_authenticated/`; user data is read/written from the browser via the generic helpers in `src/lib/db.ts` (RLS scopes rows to `auth.uid()`). Why: one consistent CRUD path for all personal modules.
- Internet data (RSS, scraping) is fetched only in `createServerFn` handlers (`src/lib/*.functions.ts`). Why: avoids CORS and keeps keys server-side.
- Shared UI/helpers must not be exported from route files; put them in `src/components` or `src/lib`. Why: route code-splitting breaks cross-route imports.
- Finance totals use a pure tested helper. Why: keep calculations consistent across charts and summaries.
- Exchange and finance records are owner-scoped Cloud rows; subscription forecasts are separate from recorded expenses. Why: persistence must stay private and recurring costs must not double-count actual spending.
- Display names use Auth user metadata and a shared query, not a new profiles table. Why: the only account field needed is the greeting name.
- "Today" and "now" come from `localDate`/`localTime` in `src/lib/timezone.ts` (Istanbul by default, Paris or device time from Settings, mirrored to user_metadata.time_zone); never use `new Date()` getters or a hard-coded zone for calendar dates. Local and Google events merge by external ID. Why: countdowns, streaks and "current class" stay right when the user is abroad, and synced events appear once.
- News has one source of truth: `getNewsBrief` (`src/lib/news-brief.functions.ts`) fetches the built-in feeds plus the user's RSS sources and returns both the four-section brief and the "Tüm haberler" list; sections come from `classify`, same-story grouping from `groupSameStory` (stricter than the brief's clustering). Previews show sanitized RSS excerpts only. Why: both tabs agree, and reading needs no unsafe HTML or article scraping.
- Standalone pages in `public/` (`spor/`, `erasmus/`) are shown inside the hub through `EmbeddedPage` (an iframe under the shell), not rewritten as React. The Erasmus page was a Claude artifact: its `claude.use('db')` calls are served by the adapter at the top of its script, reading `content.json` for read-only content and `window.parent.__hubErasmus` (`src/lib/erasmus-store.ts`, table `erasmus_items`) for trips and the Paris budget. It is the only Paris budget in the app. Why: keep the user's own pages intact while their data follows the account.
- Per-user settings that are not records live in Auth user metadata (`today_layout`, `time_zone`, `paris_departure`, `erasmus_done`, reading goals), always read through a pure `normalize*` helper that repairs bad or old values. Why: no table or migration for a preference, and a broken saved value never breaks a page.
- Erasmus steps marked "bilkent" must match Bilkent's official checklist (`ERASMUS_SOURCE_URL`); other steps are marked "extra" and phrased as something to confirm. Never state fees, deadlines or legal requirements as fact. Why: the user acts on this list.
- Old pages redirect instead of disappearing: `/weekly` → `/plan?tab=summary`, `/calendar` → `/plan?tab=month`, `/focus` and `/habits` → `/routines`, `/gpa` → `/schedule?tab=gpa`, `/movies` → `/library`, `/books` → `/library?tab=books`. Merged pages keep their content in `src/components/*Panel.tsx` / `CalendarMonth.tsx` and show it as tabs. The Sciences Po task board was removed; open tasks were copied to todos once (`exchange_tasks_moved` in user metadata, old rows kept). Why: bookmarks and the installed-app shortcuts keep working.
- UI copy and style: no emoji in system text (habit icons chosen by the user are data), sentence-case labels (no uppercase/letter-spaced eyebrows), `Empty` is a plain sentence, card titles are the link to their page. Section colours come from `toneOf` and appear only on the current sidebar item and the page eyebrow. Why: keep the interface quiet and consistent.
- `src/integrations/**` and `src/routeTree.gen.ts` are generated; do not hand-edit them (ESLint ignores them). Why: Lovable and the router rewrite them.
