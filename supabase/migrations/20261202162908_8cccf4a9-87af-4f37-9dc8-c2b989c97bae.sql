ALTER TABLE public.scoreholio_live_settings
  ADD COLUMN overlay_game_id text,
  ADD COLUMN overlay_courts integer[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT scoreholio_overlay_game_id_format CHECK (overlay_game_id IS NULL OR overlay_game_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  ADD CONSTRAINT scoreholio_overlay_courts_range CHECK (cardinality(overlay_courts) <= 32 AND 1 <= ALL (overlay_courts) AND 999 >= ALL (overlay_courts));

ALTER TABLE public.scoreholio_overlay_key
  ADD CONSTRAINT scoreholio_overlay_key_prefix CHECK (overlay_key IS NULL OR overlay_key ~ '^sh_ovl_[A-Za-z0-9_-]+$');

CREATE OR REPLACE FUNCTION public.get_live_scoreholio_overlay_key()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT k.overlay_key
  FROM public.scoreholio_overlay_key k
  WHERE k.overlay_key LIKE 'sh_ovl\_%'
    AND EXISTS (SELECT 1 FROM public.scoreholio_live_settings s WHERE s.enabled OR public.current_user_is_admin() IS TRUE)
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_live_scoreholio_overlay_key() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_live_scoreholio_overlay_key() TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_live_scoreholio_overlay_key() IS 'Returns only the Scoreholio overlay-only key (sh_ovl_) while the live page is on. Scoreholio documents overlay keys as safe in HTML; they cannot call /v1.';