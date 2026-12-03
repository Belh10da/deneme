ALTER TABLE public.finance_expenses ADD COLUMN currency text NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY','EUR')), ADD COLUMN original_amount numeric(12,2) CHECK (original_amount IS NULL OR original_amount > 0);
ALTER TABLE public.books ADD COLUMN finished_at date;
ALTER TABLE public.movies ADD COLUMN watched_at date;
CREATE TABLE public.book_quotes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE, text text NOT NULL CHECK (length(text) BETWEEN 1 AND 2000), page integer CHECK (page IS NULL OR page > 0), note text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_quotes TO authenticated; GRANT ALL ON public.book_quotes TO service_role;
ALTER TABLE public.book_quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_rows ON public.book_quotes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
