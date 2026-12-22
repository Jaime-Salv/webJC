/* Fuente común de asistencia administrativa. Mantiene la regla histórica del PIN. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.JCAttendanceData=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const key=x=>String(x), cmp=(a,b)=>String(a||'').localeCompare(String(b||''),'es',{sensitivity:'base'}),pct=(n,d)=>d?Math.round(n*1000/d)/10:null;
 const byEvent=rows=>{const m=new Map();for(const r of rows){const k=key(r.evento_id);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
 function instrumentAt(row,current){
  // Never substitute today's instrument for a missing historical value.
  const value=row && Object.hasOwn(row,'instrumento_registro') ? row.instrumento_registro : current;
  return String(value||'').trim()||'Sin instrumento';
 }
 function build({events,profiles,fichas,roster,answers,attendance,justifications,manualMembers,manualAttendance,manualRoster=[]}){
  const people=new Map(profiles.map(x=>[key(x.id),x])),members=new Map(fichas.map(x=>[key(x.usuario_id),x]));
  const rs=byEvent(roster),as=byEvent(answers),ts=byEvent(attendance),js=byEvent(justifications),ms=byEvent(manualAttendance);
  const manualPeople=new Map(manualMembers.map(m=>[key(m.id),m])), manualByEvent=byEvent(manualRoster);
  return events.map(event=>{
   const k=key(event.id),rmap=new Map((as.get(k)||[]).map(x=>[key(x.usuario_id),x])),amap=new Map((ts.get(k)||[]).map(x=>[key(x.usuario_id),x])),jmap=new Map((js.get(k)||[]).map(x=>[key(x.usuario_id),x])),mmap=new Map((ms.get(k)||[]).map(x=>[key(x.musico_id),x]));
   const rows=(rs.get(k)||[]).filter(c=>people.has(key(c.usuario_id))).map(c=>{const id=key(c.usuario_id),a=amap.get(id),j=jmap.get(id),p=people.get(id),f=members.get(id),estado=a?.estado||(j?.estado==='aceptada'?'justificada':'sin_fichaje');return {id:'cuenta:'+id,nombre:f?.nombre||p?.nombre_completo||p?.username||'Sin nombre',instrumento:instrumentAt(a,f?.instrumento),referencia:!!a?.instrumento_referencia,acceso:'cuenta',estado,respuesta:rmap.get(id)?.respuesta||null,valor:estado==='presente'?1:0};});
   const manualConv=new Map((manualByEvent.get(k)||[]).map(x=>[key(x.musico_id),x]));
   for(const a of ms.get(k)||[])if(!manualConv.has(key(a.musico_id)))manualConv.set(key(a.musico_id),{musico_id:a.musico_id,instrumento:a.instrumento_registro,origen:'registro'});
   for(const [id,conv] of manualConv){const m=manualPeople.get(id),a=mmap.get(id),estado=a?.estado||'sin_fichaje';rows.push({id:'pin:'+id,nombre:m?.nombre||'Músico PIN',instrumento:instrumentAt(a,conv.instrumento),referencia:!!a?.instrumento_referencia,acceso:'pin',estado,respuesta:null,valor:estado==='presente'?1:0});}
   rows.sort((a,b)=>cmp(a.instrumento,b.instrumento)||cmp(a.nombre,b.nombre));
   const yes=rows.filter(p=>p.estado==='presente').length,miss=rows.filter(p=>p.estado==='sin_fichaje').length,forecast=rows.filter(p=>p.respuesta==='voy').length;
   return {event,rows,total:rows.length,yes,miss,forecast,coverage:pct(yes,rows.length)};
  });
 }
 function summarize(records){
  const m=new Map(),map={presente:'presentes',ausente:'ausentes',justificada:'justificadas',incidencia:'incidencias',sin_fichaje:'sin_fichaje'};
  for(const r of records)for(const p of r.rows){
   const k=p.id+'|'+r.event.tipo;
   if(!m.has(k))m.set(k,{id:p.id,nombre:p.nombre,instrumento:p.instrumento,acceso:p.acceso,tipo:r.event.tipo,total:0,presentes:0,ausentes:0,justificadas:0,incidencias:0,sin_fichaje:0});
   const x=m.get(k);if(x.instrumento!==p.instrumento)x.instrumento='Varios · ver eventos';x.total++;x[map[p.estado]||'sin_fichaje']++;
  }
  return [...m.values()].sort((a,b)=>cmp(a.instrumento,b.instrumento)||cmp(a.nombre,b.nombre)||cmp(a.tipo,b.tipo));
 }
 function memberActivity(records,id){
  const kinds=['ensayo','actuacion','extraordinario'];
  const activity=records.flatMap(r=>{const p=r.rows.find(x=>x.id===id);return p?[{event:r.event,instrumento:p.instrumento,estado:p.estado,respuesta:p.respuesta,acceso:p.acceso}]:[];}).sort((a,b)=>Date.parse(b.event.inicio)-Date.parse(a.event.inicio));
  const stats=list=>{const counts={presente:0,ausente:0,justificada:0,incidencia:0,sin_fichaje:0};for(const item of list)counts[Object.hasOwn(counts,item.estado)?item.estado:'sin_fichaje']++;return {total:list.length,...counts,percent:pct(counts.presente,list.length)};};
  return {activity,byKind:kinds.map(tipo=>({tipo,...stats(activity.filter(a=>a.event.tipo===tipo))})),overall:stats(activity)};
 }
 let cache=null,inflight=null,revision=0;
 function invalidate(){revision++;cache=null;inflight=null;}
 async function snapshot(desde,hasta,{force=false}={}){
  const B=window.JCBanda;
  if(!desde||!hasta||desde>hasta||(Date.parse(hasta)-Date.parse(desde))/86400000>1830)throw Error('Selecciona un intervalo válido de hasta cinco años.');
  const k=desde+'|'+hasta;
  if(!force&&cache?.key===k&&Date.now()-cache.time<60000)return cache.value;
  if(inflight?.key===k&&inflight.revision===revision)return inflight.promise;
  const gen=revision;
  const promise=(async()=>{
   const next=new Date(hasta+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);
   const from=B.madridISO(desde+'T00:00'),to=B.madridISO(next.toISOString().slice(0,10)+'T00:00');
   const events=(await B.query('banda_eventos',q=>q.eq('estado','publicado').gte('inicio',from).lt('inicio',to).order('inicio'))).filter(e=>Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)<=Date.now());
   if(!events.length)return {records:[],reports:[],desde,hasta};
   const rpc=async(action,datos={})=>{const {data,error}=await clienteSupabase.rpc('banda_pin_admin',{p_accion:action,p_datos:datos});if(error)throw Error(error.message);if(!Array.isArray(data))throw Error('Respuesta inesperada al consultar fichajes PIN.');return data;};
   const [profiles,fichas,manualMembers]=await Promise.all([B.query('perfiles'),B.query('banda_fichas'),rpc('listar')]);
   let roster=[],answers=[],attendance=[],justifications=[],manualAttendance=[],manualRoster=[];
   for(let i=0;i<events.length;i+=75){
    const ids=events.slice(i,i+75).map(e=>e.id);
    const [r,a,t,j,m]=await Promise.all(['banda_convocados','banda_respuestas','banda_asistencias','banda_justificaciones','banda_convocados_manuales'].map(table=>B.query(table,q=>q.in('evento_id',ids))));
    roster.push(...r);answers.push(...a);attendance.push(...t);justifications.push(...j);manualRoster.push(...m);
   }
   if(manualMembers.length)for(let i=0;i<events.length;i+=6){
    const rows=await Promise.all(events.slice(i,i+6).map(e=>rpc('asistencias',{evento_id:e.id})));manualAttendance.push(...rows.flat());
   }
   const records=build({events,profiles,fichas,roster,answers,attendance,justifications,manualMembers,manualAttendance,manualRoster});
   return {records,reports:summarize(records),desde,hasta};
  })();
  inflight={key:k,revision:gen,promise};
  try{const value=await promise;if(revision===gen)cache={key:k,time:Date.now(),value};return value;}
  finally{if(inflight?.promise===promise)inflight=null;}
 }
 if(typeof document!=='undefined')for(const name of ['agenda:refresh','jc:attendance-changed','banda:select'])document.addEventListener(name,invalidate);
 return {instrumentAt,build,summarize,memberActivity,snapshot,invalidate,pct};
});