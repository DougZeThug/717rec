CREATE OR REPLACE FUNCTION public.scoreholio_court_urls_valid(urls jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT jsonb_typeof(urls) = 'array'
    AND jsonb_array_length(urls) <= 32
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(urls) e
      WHERE jsonb_typeof(e) <> 'string'
         OR (e #>> '{}') !~ '^https://([a-z0-9-]+\.)?scoreholio\.com/'
    )
$$;
ALTER TABLE public.scoreholio_live_settings DROP CONSTRAINT scoreholio_court_urls_array;
ALTER TABLE public.scoreholio_live_settings ADD CONSTRAINT scoreholio_court_urls_array CHECK (public.scoreholio_court_urls_valid(court_urls));
ALTER TABLE public.scoreholio_live_settings ADD CONSTRAINT scoreholio_overlay_courts_no_nulls CHECK (array_position(overlay_courts, NULL) IS NULL);