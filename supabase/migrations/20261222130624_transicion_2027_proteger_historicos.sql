-- Transición de temporadas. No cierres ni altas de año en esta migración.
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
CREATE OR REPLACE FUNCTION public.activar_repertorio_temporada(p_id_repertorio uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
    v_estado text; v_anio integer;
begin
    if not public.es_admin() then
        raise exception 'Solo un administrador puede activar repertorios.' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(9942211);
    if exists (select 1 from public.maestro_procesiones where estado = 'Activa') then
        raise exception 'No se puede cambiar el repertorio activo mientras hay una actuación en directo.' using errcode = '55000';
    end if;
    select estado,temporada into v_estado,v_anio from public.repertorios_temporada
    where id_repertorio = p_id_repertorio for update;
    if v_estado is null then
        raise exception 'El repertorio no existe.' using errcode = '22023';
    end if;
    if v_estado <> 'Borrador' then raise exception 'Solo puede publicarse un repertorio en borrador.'; end if;
    if not exists (select 1 from public.temporadas_actividad where anio=v_anio and estado='Abierta') then raise exception 'Abre primero la temporada de actividad correspondiente.'; end if;
    if not exists (select 1 from public.repertorio_temporada_marchas
                   where id_repertorio = p_id_repertorio) then
        raise exception 'No se puede activar un repertorio vacío.' using errcode = '22023';
    end if;
    -- Se respeta el orden revisado por el administrador; A-Z es una acción aparte.
    update public.repertorios_temporada set estado = 'Archivado'
    where estado = 'Activo' and id_repertorio <> p_id_repertorio;
    update public.repertorios_temporada
    set estado = 'Activo', activado_en = coalesce(activado_en, now())
    where id_repertorio = p_id_repertorio;
end;
$function$
;

-- El borrador es privado; las temporadas activas y archivadas siguen siendo públicas.
drop policy if exists repertorios_temporada_select_publico on public.repertorios_temporada;
create policy repertorios_temporada_select_anon on public.repertorios_temporada for select to anon using (estado in ('Activo','Archivado'));
create policy repertorios_temporada_select_auth on public.repertorios_temporada for select to authenticated using (estado in ('Activo','Archivado') or (select public.es_admin()));
drop policy if exists repertorio_temporada_marchas_select_publico on public.repertorio_temporada_marchas;
create policy repertorio_temporada_marchas_select_anon on public.repertorio_temporada_marchas for select to anon using (exists(select 1 from public.repertorios_temporada r where r.id_repertorio=repertorio_temporada_marchas.id_repertorio and r.estado in ('Activo','Archivado')));
create policy repertorio_temporada_marchas_select_auth on public.repertorio_temporada_marchas for select to authenticated using ((select public.es_admin()) or exists(select 1 from public.repertorios_temporada r where r.id_repertorio=repertorio_temporada_marchas.id_repertorio and r.estado in ('Activo','Archivado')));

-- La misma barrera de temporada protege cualquier vía de iniciar un directo.
create or replace function jc_private.validar_inicio_temporada()
returns trigger language plpgsql security definer set search_path='' as $$
declare rid uuid; v_anio integer;
begin
 if new.estado is distinct from 'Activa' then return new; end if;
 if tg_op='UPDATE' then
   if old.estado='Activa' and new.fecha is not distinct from old.fecha and new.id_repertorio is not distinct from old.id_repertorio then return new; end if;
 end if;
 perform pg_advisory_xact_lock(9942211);
 v_anio:=extract(year from new.fecha)::integer;
 if not exists (select 1 from public.temporadas_actividad t where t.anio=v_anio and t.estado='Abierta') then
   raise exception 'Abre primero la temporada de actividad %.',v_anio;
 end if;
 select r.id_repertorio into rid from public.repertorios_temporada r where r.temporada=v_anio and r.estado='Activo';
 new.id_repertorio:=rid;
 return new;
end $$;
drop trigger if exists jc_validar_inicio_temporada on public.maestro_procesiones;
create trigger jc_validar_inicio_temporada before insert or update of estado,fecha,id_repertorio on public.maestro_procesiones for each row execute function jc_private.validar_inicio_temporada();
revoke all on function jc_private.validar_inicio_temporada() from public,anon,authenticated;

-- Rechazar cualquier número que no corresponda al catálogo anual vinculado.
-- No completar, renumerar ni tocar las interpretaciones antiguas.
create or replace function jc_private.validar_numero_anual()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.numero_repertorio is null then return new; end if;
 if tg_op='UPDATE' then
  if row(new.id_procesion,new.id_marcha,new.numero_repertorio) is not distinct from row(old.id_procesion,old.id_marcha,old.numero_repertorio) then return new; end if;
 end if;
 if not exists(select 1 from public.maestro_procesiones p join public.repertorios_temporada r on r.id_repertorio=p.id_repertorio and r.temporada=extract(year from p.fecha)::integer join public.repertorio_temporada_marchas m on m.id_repertorio=r.id_repertorio where p.id_procesion=new.id_procesion and m.id_marcha=new.id_marcha and m.numero_repertorio=new.numero_repertorio) then
  raise exception 'El número anual no coincide con el repertorio de esta actuación. Conserva el registro pendiente o introduce el título sin número.';
 end if;
 return new;
end $$;
drop trigger if exists jc_validar_numero_anual on public.repertorio_transaccional;
create trigger jc_validar_numero_anual before insert or update of id_procesion,id_marcha,numero_repertorio on public.repertorio_transaccional for each row execute function jc_private.validar_numero_anual();
revoke all on function jc_private.validar_numero_anual() from public,anon,authenticated;

-- Cerrar indicadores caducados. El plazo y los datos de asistencia se conservan.
update public.banda_eventos set fichaje_abierto=false
where fichaje_abierto and (estado<>'publicado' or abierto_hasta is null or abierto_hasta<=now() or fin+case when tipo='ensayo' then interval '30 minutes' else interval '0 minutes' end<=now());

-- Convocatorias PIN por evento: evidencia registrada a partir de ahora.
create table public.banda_convocados_manuales (
 evento_id uuid not null references public.banda_eventos(id) on delete cascade,
 musico_id uuid not null references public.banda_musicos_manuales(id) on delete restrict,
 instrumento text,
 origen text not null check (origen in ('convocatoria','registro')),
 creado_en timestamptz not null default now(),
 primary key(evento_id,musico_id)
);
alter table public.banda_convocados_manuales enable row level security;
revoke all on public.banda_convocados_manuales from anon,authenticated;
grant select on public.banda_convocados_manuales to authenticated;
create policy convocatoria_manual_admin on public.banda_convocados_manuales for select to authenticated using ((select public.es_admin()));
create index banda_convocados_manuales_musico_idx on public.banda_convocados_manuales(musico_id);

-- Para los eventos históricos, solo asistencia real: no inventar convocatorias antiguas.
insert into public.banda_convocados_manuales(evento_id,musico_id,instrumento,origen)
select evento_id,musico_id,instrumento_registro,'registro' from public.banda_asistencias_manuales on conflict do nothing;
-- Para actividades futuras, convocar automáticamente a las fichas manuales activas.
insert into public.banda_convocados_manuales(evento_id,musico_id,instrumento,origen)
select e.id,m.id,m.instrumento,'convocatoria'
from public.banda_eventos e cross join public.banda_musicos_manuales m
where e.estado='publicado' and e.inicio>now() and m.activo on conflict do nothing;

create or replace function jc_private.actualizar_convocatoria_pin_evento()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- El evento anterior y los fichajes originales permanecen inmutables.
 if new.inicio<=now() then return new; end if;
 if tg_op='UPDATE' then if old.inicio<=now() then return new; end if; end if;
 if new.estado='publicado' then
   insert into public.banda_convocados_manuales(evento_id,musico_id,instrumento,origen)
   select new.id,m.id,m.instrumento,'convocatoria' from public.banda_musicos_manuales m where m.activo
   on conflict(evento_id,musico_id) do nothing;
 end if;
 return new;
end $$;
create trigger jc_convocatoria_pin_evento after insert or update of estado,inicio on public.banda_eventos
for each row execute function jc_private.actualizar_convocatoria_pin_evento();
revoke all on function jc_private.actualizar_convocatoria_pin_evento() from public,anon,authenticated;

create or replace function jc_private.actualizar_convocatoria_pin_musico()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.activo then
   insert into public.banda_convocados_manuales(evento_id,musico_id,instrumento,origen)
   select e.id,new.id,new.instrumento,'convocatoria' from public.banda_eventos e where e.estado='publicado' and e.inicio>now()
   on conflict(evento_id,musico_id) do update set instrumento=excluded.instrumento
   where banda_convocados_manuales.origen='convocatoria' and not exists(select 1 from public.banda_asistencias_manuales a where a.evento_id=excluded.evento_id and a.musico_id=excluded.musico_id);
 else
   delete from public.banda_convocados_manuales c using public.banda_eventos e
   where c.evento_id=e.id and c.musico_id=new.id and e.inicio>now() and c.origen='convocatoria'
   and not exists(select 1 from public.banda_asistencias_manuales a where a.evento_id=c.evento_id and a.musico_id=c.musico_id);
 end if;
 return new;
end $$;
create trigger jc_convocatoria_pin_musico after insert or update of activo,instrumento on public.banda_musicos_manuales
for each row execute function jc_private.actualizar_convocatoria_pin_musico();
revoke all on function jc_private.actualizar_convocatoria_pin_musico() from public,anon,authenticated;

create or replace function jc_private.registrar_convocatoria_pin_fichaje()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.banda_convocados_manuales(evento_id,musico_id,instrumento,origen)
 values(new.evento_id,new.musico_id,new.instrumento_registro,'registro') on conflict(evento_id,musico_id) do nothing;
 return new;
end $$;
create trigger jc_convocatoria_pin_fichaje after insert or update on public.banda_asistencias_manuales
for each row execute function jc_private.registrar_convocatoria_pin_fichaje();
revoke all on function jc_private.registrar_convocatoria_pin_fichaje() from public,anon,authenticated;
