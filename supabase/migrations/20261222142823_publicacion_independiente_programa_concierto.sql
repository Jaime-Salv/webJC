-- El anuncio y el programa son publicaciones independientes.
ALTER TABLE public.conciertos
  ADD COLUMN programa_publicado boolean NOT NULL DEFAULT false;

-- Mantener íntegramente visibles los programas publicados que ya existían.
UPDATE public.conciertos c SET programa_publicado = true
WHERE c.estado = 'Publicado'
  AND EXISTS (SELECT 1 FROM public.concierto_obras o WHERE o.id_concierto = c.id_concierto);

ALTER POLICY concierto_obras_select_anon ON public.concierto_obras
USING (EXISTS (SELECT 1 FROM public.conciertos c
  WHERE c.id_concierto = concierto_obras.id_concierto
    AND c.estado = 'Publicado' AND c.programa_publicado));

ALTER POLICY concierto_obras_select_autenticado ON public.concierto_obras
USING ((SELECT public.es_admin()) OR EXISTS (SELECT 1 FROM public.conciertos c
  WHERE c.id_concierto = concierto_obras.id_concierto
    AND c.estado = 'Publicado' AND c.programa_publicado));
