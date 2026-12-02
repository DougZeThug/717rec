CREATE TABLE public.scoreholio_live_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  title text NOT NULL DEFAULT 'Live Blind Draw',
  dashboard_url text,
  bracket_url text,
  court_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT scoreholio_dashboard_url_host CHECK (dashboard_url IS NULL OR dashboard_url ~ '^https://([a-z0-9-]+\.)?scoreholio\.com/'),
  CONSTRAINT scoreholio_bracket_url_host CHECK (bracket_url IS NULL OR bracket_url ~ '^https://([a-z0-9-]+\.)?scoreholio\.com/'),
  CONSTRAINT scoreholio_court_urls_array CHECK (jsonb_typeof(court_urls) = 'array' AND jsonb_array_length(court_urls) <= 32)
);
GRANT SELECT ON public.scoreholio_live_settings TO anon;
GRANT SELECT, INSERT, UPDATE ON public.scoreholio_live_settings TO authenticated;
GRANT ALL ON public.scoreholio_live_settings TO service_role;
ALTER TABLE public.scoreholio_live_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view enabled live settings" ON public.scoreholio_live_settings FOR SELECT TO anon, authenticated USING (enabled OR (SELECT public.current_user_is_admin()));
CREATE POLICY "Admins can insert live settings" ON public.scoreholio_live_settings FOR INSERT TO authenticated WITH CHECK ((SELECT public.current_user_is_admin()));
CREATE POLICY "Admins can update live settings" ON public.scoreholio_live_settings FOR UPDATE TO authenticated USING ((SELECT public.current_user_is_admin())) WITH CHECK ((SELECT public.current_user_is_admin()));
CREATE TRIGGER scoreholio_live_settings_updated_at BEFORE UPDATE ON public.scoreholio_live_settings FOR EACH ROW EXECUTE FUNCTION public.trg_set_timestamp();
INSERT INTO public.scoreholio_live_settings (singleton) VALUES (true);

CREATE TABLE public.scoreholio_overlay_key (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  overlay_key text CHECK (overlay_key IS NULL OR length(overlay_key) <= 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.scoreholio_overlay_key TO authenticated;
GRANT ALL ON public.scoreholio_overlay_key TO service_role;
ALTER TABLE public.scoreholio_overlay_key ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view overlay key" ON public.scoreholio_overlay_key FOR SELECT TO authenticated USING ((SELECT public.current_user_is_admin()));
CREATE POLICY "Admins can insert overlay key" ON public.scoreholio_overlay_key FOR INSERT TO authenticated WITH CHECK ((SELECT public.current_user_is_admin()));
CREATE POLICY "Admins can update overlay key" ON public.scoreholio_overlay_key FOR UPDATE TO authenticated USING ((SELECT public.current_user_is_admin())) WITH CHECK ((SELECT public.current_user_is_admin()));
CREATE TRIGGER scoreholio_overlay_key_updated_at BEFORE UPDATE ON public.scoreholio_overlay_key FOR EACH ROW EXECUTE FUNCTION public.trg_set_timestamp();
INSERT INTO public.scoreholio_overlay_key (singleton) VALUES (true);