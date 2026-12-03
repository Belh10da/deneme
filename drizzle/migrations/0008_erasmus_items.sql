-- Erasmus routes page (public/erasmus, /rotalar): the user's trips, Paris living budget and an
-- import marker, one JSON document per row. Read-only content ships with the app (content.json).
CREATE TABLE public.erasmus_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), kind text NOT NULL CHECK (kind IN ('trip','paris_budget','meta')), data jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.erasmus_items TO authenticated; GRANT ALL ON public.erasmus_items TO service_role;
ALTER TABLE public.erasmus_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_rows ON public.erasmus_items FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
