-- Migrations 0004–0008 in one go, safe to run more than once (IF NOT EXISTS everywhere).
-- Runs as a single transaction: if any line fails, nothing is changed.
-- See VERITABANI.md for how to apply it in Lovable.

BEGIN;

-- 0004: recurring to-dos, weekly study target per course
ALTER TABLE public.todos
  ADD COLUMN IF NOT EXISTS repeat text NOT NULL DEFAULT 'none'
  CHECK (repeat IN ('none','daily','weekdays','weekly','monthly'));
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS weekly_target_minutes integer
  CHECK (weekly_target_minutes IS NULL OR weekly_target_minutes >= 0);

-- 0005: euro expenses, finished/watched dates, book quotes
ALTER TABLE public.finance_expenses
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY','EUR')),
  ADD COLUMN IF NOT EXISTS original_amount numeric(12,2) CHECK (original_amount IS NULL OR original_amount > 0);
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS finished_at date;
ALTER TABLE public.movies ADD COLUMN IF NOT EXISTS watched_at date;

CREATE TABLE IF NOT EXISTS public.book_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 2000),
  page integer CHECK (page IS NULL OR page > 0),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_quotes TO authenticated;
GRANT ALL ON public.book_quotes TO service_role;
ALTER TABLE public.book_quotes ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'book_quotes' AND policyname = 'own_rows') THEN
    CREATE POLICY own_rows ON public.book_quotes FOR ALL TO authenticated
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 0006: places (Mekanlar)
CREATE TABLE IF NOT EXISTS public.places (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'Diğer',
  city text,
  address text,
  maps_url text,
  lat double precision CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng double precision CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  note text,
  visited boolean NOT NULL DEFAULT false,
  rating smallint CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.places TO authenticated;
GRANT ALL ON public.places TO service_role;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'places' AND policyname = 'own_rows') THEN
    CREATE POLICY own_rows ON public.places FOR ALL TO authenticated
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 0007: Siyaset Lab was removed; its saved scenarios are deleted (approved by the user, 2026-10-28).
DROP TABLE IF EXISTS public.election_scenarios;

-- 0008: Erasmus routes (trips, Paris living budget, import marker)
CREATE TABLE IF NOT EXISTS public.erasmus_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('trip','paris_budget','meta')),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.erasmus_items TO authenticated;
GRANT ALL ON public.erasmus_items TO service_role;
ALTER TABLE public.erasmus_items ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'erasmus_items' AND policyname = 'own_rows') THEN
    CREATE POLICY own_rows ON public.erasmus_items FOR ALL TO authenticated
      USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

COMMIT;
