DROP FUNCTION public.get_live_scoreholio_overlay_key();
GRANT SELECT (overlay_key) ON public.scoreholio_overlay_key TO anon;
CREATE POLICY "Public can view overlay key while live page is on" ON public.scoreholio_overlay_key
  FOR SELECT TO anon, authenticated
  USING (overlay_key LIKE 'sh_ovl\_%' AND EXISTS (SELECT 1 FROM public.scoreholio_live_settings s WHERE s.enabled));