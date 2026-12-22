CREATE OR REPLACE FUNCTION public.gestionar_temporada_actividad(p_anio integer, p_accion text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_estado text;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede gestionar temporadas.' using errcode='42501';
  end if;
  if p_anio < 2000 or p_anio > 2100 then
    raise exception 'Año fuera de rango.' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(9942211);
  if p_accion = 'abrir' then
    insert into public.temporadas_actividad(anio,estado)
      values(p_anio,'Abierta') on conflict(anio) do nothing;
    select estado into v_estado from public.temporadas_actividad where anio=p_anio;
    if v_estado <> 'Abierta' then
      raise exception 'La temporada ya está cerrada. No se reabre automáticamente.';
    end if;
    return;
  elsif p_accion = 'cerrar' then
    select estado into v_estado from public.temporadas_actividad where anio=p_anio for update;
    if v_estado is null or v_estado <> 'Abierta' then
      raise exception 'La temporada no está abierta.';
    end if;
    if exists (select 1 from public.maestro_procesiones
        where fecha >= make_date(p_anio,1,1) and fecha < make_date(p_anio+1,1,1)
        and estado in ('Activa','Programada')) then
      raise exception 'Hay actuaciones activas o programadas en ese año. Revísalas antes de cerrar.';
    end if;
    if exists (select 1 from public.conciertos c
        where c.fecha >= make_date(p_anio,1,1) and c.fecha < make_date(p_anio+1,1,1)
        and c.estado='Publicado' and not coalesce(c.archivado,false)
        and not exists (select 1 from public.maestro_procesiones p
          where p.concierto_id=c.id_concierto and p.estado='Finalizada')) then
      raise exception 'Hay conciertos publicados sin registro finalizado. Revísalos antes de cerrar.';
    end if;
    if exists (select 1 from public.banda_eventos e where e.estado='publicado' and extract(year from e.inicio at time zone 'Europe/Madrid')::integer=p_anio and e.fin + case when e.tipo='ensayo' then interval '30 minutes' else interval '0 minutes' end > now()) then
      raise exception 'Hay convocatorias internas pendientes en ese año. Espera a que finalicen o cancela solo las que no se celebrarán.';
    end if;
    update public.temporadas_actividad set estado='Cerrada',cerrada_en=now()
      where anio=p_anio;
    -- Se retira el repertorio de esa temporada; NO se activa el del año siguiente.
    update public.repertorios_temporada set estado='Archivado'
      where temporada=p_anio and estado='Activo';
    return;
  else
    raise exception 'Acción no reconocida.';
  end if;
end;
$function$
;
