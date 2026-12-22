DO $test$
DECLARE
  cid bigint; oid bigint; uid_admin uuid; uid_musico uuid; old_public bigint; n bigint;
BEGIN
  SELECT id INTO uid_admin FROM public.perfiles WHERE rol='admin' LIMIT 1;
  SELECT id INTO uid_musico FROM public.perfiles WHERE rol IS DISTINCT FROM 'admin' LIMIT 1;
  IF uid_admin IS NULL OR uid_musico IS NULL THEN RAISE EXCEPTION 'Missing test roles'; END IF;
  SELECT id_concierto INTO old_public FROM public.conciertos WHERE programa_publicado AND archivado LIMIT 1;
  IF old_public IS NULL THEN RAISE EXCEPTION 'No historical program'; END IF;
  BEGIN
    SELECT coalesce(min(id_concierto),0)-1 INTO cid FROM public.conciertos;
    SELECT coalesce(min(id_obra),0)-1 INTO oid FROM public.concierto_obras;
    INSERT INTO public.conciertos (id_concierto,titulo,fecha,hora,fin_hora,lugar,estado)
    OVERRIDING SYSTEM VALUE VALUES (cid,'PRUEBA TRANSACCIONAL NO PERSISTENTE',CURRENT_DATE-1,'20:00','21:00','Prueba','Publicado');
    IF (SELECT programa_publicado FROM public.conciertos WHERE id_concierto=cid) THEN RAISE EXCEPTION 'Default visible'; END IF;
    EXECUTE 'SET LOCAL ROLE anon';
    SELECT count(*) INTO n FROM public.conciertos WHERE id_concierto=cid;
    IF n<>1 THEN RAISE EXCEPTION 'Anuncio sin obras no visible'; END IF;
    EXECUTE 'RESET ROLE';
    INSERT INTO public.concierto_obras(id_obra,id_concierto,orden,titulo,compositor)
    OVERRIDING SYSTEM VALUE VALUES (oid,cid,1,'PRUEBA NO PERSISTENTE','Prueba');
    EXECUTE 'SET LOCAL ROLE anon';
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=cid;
    IF n<>0 THEN RAISE EXCEPTION 'Anon lee programa oculto'; END IF;
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=old_public;
    IF n<1 THEN RAISE EXCEPTION 'Programa histórico perdido'; END IF;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claim.sub',uid_musico::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF public.es_admin() THEN RAISE EXCEPTION 'Role mismatch musician'; END IF;
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=cid;
    IF n<>0 THEN RAISE EXCEPTION 'Musico lee programa oculto'; END IF;
    EXECUTE 'RESET ROLE';
    PERFORM set_config('request.jwt.claim.sub',uid_admin::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF NOT public.es_admin() THEN RAISE EXCEPTION 'Role mismatch admin'; END IF;
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=cid;
    IF n<>1 THEN RAISE EXCEPTION 'Admin no lee programa oculto'; END IF;
    UPDATE public.conciertos SET programa_publicado=true WHERE id_concierto=cid;
    EXECUTE 'RESET ROLE';
    EXECUTE 'SET LOCAL ROLE anon';
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=cid;
    IF n<>1 THEN RAISE EXCEPTION 'Programa publicado no visible'; END IF;
    EXECUTE 'RESET ROLE';
    EXECUTE 'SET LOCAL ROLE authenticated';
    UPDATE public.conciertos SET programa_publicado=false WHERE id_concierto=cid;
    EXECUTE 'RESET ROLE';
    EXECUTE 'SET LOCAL ROLE anon';
    SELECT count(*) INTO n FROM public.concierto_obras WHERE id_concierto=cid;
    IF n<>0 THEN RAISE EXCEPTION 'Ocultar no protege'; END IF;
    SELECT count(*) INTO n FROM public.conciertos WHERE id_concierto=cid;
    IF n<>1 THEN RAISE EXCEPTION 'Ocultar programa retira anuncio'; END IF;
    EXECUTE 'RESET ROLE';
    IF (SELECT count(*) FROM public.concierto_obras WHERE id_concierto=cid)<>1 THEN RAISE EXCEPTION 'Obra perdida'; END IF;
    RAISE EXCEPTION USING ERRCODE='P0427',MESSAGE='rollback intencional de todas las pruebas';
  EXCEPTION WHEN SQLSTATE 'P0427' THEN
    NULL;
  END;
  IF EXISTS(SELECT 1 FROM public.conciertos WHERE id_concierto=cid) THEN RAISE EXCEPTION 'Fixture persistente'; END IF;
END $test$;
