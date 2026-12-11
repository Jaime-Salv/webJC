/* Ficha individual administrativa: consulta de solo lectura y cálculo común. */
(() => {
 'use strict';
 const B=window.JCBanda,D=window.JCAttendanceData,E=B.escape,$=id=>document.getElementById(id);
 const types={ensayo:'Ensayos',actuacion:'Actuaciones',extraordinario:'Eventos internos'};
 const states={presente:'Presente',ausente:'Ausente',justificada:'Ausencia justificada',incidencia:'Incidencia',sin_fichaje:'Sin fichaje'};
 let person=null,dialog=null,seq=0,result=null,limit=20;
 const fmt=p=>p===null?'—':p.toLocaleString('es-ES',{maximumFractionDigits:1})+' %';
 const today=()=>B.dia(new Date());
 function season(){const t=today(),y=Number(t.slice(0,4))-(Number(t.slice(5,7))<9?1:0);$('jc-ma-from').value=y+'-09-01';$('jc-ma-to').value=t;}
 function mount(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.id='jc-member-activity';dialog.className='jc-member-activity';dialog.setAttribute('aria-labelledby','jc-ma-name');
  dialog.innerHTML='<header class="jc-ma-heading"><div><p class="jc-ma-eyebrow">Actividad del músico</p><h2 id="jc-ma-name"></h2><p id="jc-ma-meta" class="muted"></p></div><button type="button" id="jc-ma-close" aria-label="Cerrar actividad">Cerrar ×</button></header><form id="jc-ma-form"><div class="jc-ma-dates"><label for="jc-ma-from">Desde<input type="date" id="jc-ma-from" required></label><label for="jc-ma-to">Hasta<input type="date" id="jc-ma-to" required></label></div><div class="row jc-ma-controls"><button type="submit" class="primary">Consultar</button><button type="button" id="jc-ma-season">Temporada actual</button><button type="button" id="jc-ma-month">Este mes</button></div></form><p id="jc-ma-policy" class="muted"></p><div id="jc-ma-results" aria-live="polite"></div>';
  document.body.appendChild(dialog);
  $('jc-ma-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{seq++;person=null;result=null;$('jc-ma-results').replaceChildren();});
  $('jc-ma-form').onsubmit=e=>{e.preventDefault();refresh(true);};
  $('jc-ma-season').onclick=()=>{season();refresh();};
  $('jc-ma-month').onclick=()=>{$('jc-ma-from').value=today().slice(0,7)+'-01';$('jc-ma-to').value=today();refresh();};
  for(const id of ['jc-ma-from','jc-ma-to'])$(id).addEventListener('change',()=>{seq++;result=null;$('jc-ma-results').textContent='Pulsa Consultar para actualizar el período.';});
  dialog.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='jc-ma-more'){limit+=20;renderHistory();return;}if(b.dataset.maEvent){const id=b.dataset.maEvent;dialog.close();document.dispatchEvent(new CustomEvent('banda:select',{detail:id}));}});
  for(const name of ['jc:attendance-changed','agenda:refresh'])document.addEventListener(name,()=>{if(dialog.open&&person)refresh(true);});
 }
 function open(p){
  mount();person={...p};result=null;limit=20;seq++;
  $('jc-ma-name').textContent=p.nombre;
  $('jc-ma-meta').textContent=(p.instrumento||'Sin instrumento')+' · '+(p.type==='registered'?'Con cuenta':p.active?'Sin cuenta (PIN)':'Ficha manual inactiva');
  $('jc-ma-policy').textContent='Solo actividades finalizadas y publicadas. El porcentaje se calcula como presencias / convocatorias; sin fichaje no significa ausencia confirmada.'+(p.type==='manual'?' Para el PIN se conserva la regla histórica general: los músicos manuales activos se incluyen en todas las actividades del período. Las fichas manuales inactivas no tienen cobertura en esta estadística; no implica que no hayan asistido.':'');
  season();if(!dialog.open)dialog.showModal();refresh();
 }
 async function refresh(force=false){
  if(!person||!dialog.open)return;
  const token=++seq,p={...person},desde=$('jc-ma-from').value,hasta=$('jc-ma-to').value;
  result=null;limit=20;$('jc-ma-results').textContent='Cargando actividad…';
  if(!desde||!hasta||desde>hasta){$('jc-ma-results').textContent='Selecciona un período válido.';return;}
  if(p.type==='manual'&&!p.active){$('jc-ma-results').textContent='No hay estadísticas comparables para una ficha manual inactiva con la regla histórica actual.';return;}
  try{
   const snap=await D.snapshot(desde,hasta,{force});
   if(token!==seq||!dialog.open)return;
   result=D.memberActivity(snap.records,(p.type==='registered'?'cuenta:':'pin:')+p.id);render();
  }catch(err){if(token===seq&&dialog.open)$('jc-ma-results').textContent='No se ha podido consultar la actividad: '+err.message;}
 }
 function render(){
  const o=result.overall;
  if(!o.total){$('jc-ma-results').textContent='No constan convocatorias de este músico en el período seleccionado.';return;}
  const cards=[['Asistencia',fmt(o.percent)],['Presencias',o.presente+' / '+o.total],['Ausencias',o.ausente],['Justificadas',o.justificada],['Sin fichaje',o.sin_fichaje],['Incidencias',o.incidencia]];
  const summary=cards.map(([name,value])=>'<div class="jc-ma-stat"><span>'+E(name)+'</span><strong>'+E(value)+'</strong></div>').join('');
  const bars=result.byKind.map(k=>'<div class="jc-ma-kind"><div><strong>'+E(types[k.tipo])+'</strong><span>'+k.presente+' / '+k.total+' · '+fmt(k.percent)+'</span></div><div class="jc-ma-bar" role="progressbar" aria-label="'+E(types[k.tipo])+'" aria-valuenow="'+(k.percent??0)+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+(k.percent??0)+'%"></span></div></div>').join('');
  $('jc-ma-results').innerHTML='<section><h3>Resumen personal</h3><div class="jc-ma-stats">'+summary+'</div></section><section><h3>Asistencia por actividad</h3>'+bars+'</section><section><h3>Evolución mensual</h3><div id="jc-ma-monthly"></div></section><section><h3>Historial de actividades</h3><div class="jc-ma-dates"><label for="jc-ma-kind">Tipo<select id="jc-ma-kind"><option value="all">Todos</option><option value="ensayo">Ensayos</option><option value="actuacion">Actuaciones</option><option value="extraordinario">Eventos internos</option></select></label><label for="jc-ma-state">Estado<select id="jc-ma-state"><option value="all">Todos</option>'+Object.entries(states).map(([v,l])=>'<option value="'+v+'">'+E(l)+'</option>').join('')+'</select></label></div><div id="jc-ma-history"></div></section>';
  const months=new Map();for(const a of result.activity){const key=B.dia(a.event.inicio).slice(0,7),m=months.get(key)||{total:0,present:0};m.total++;if(a.estado==='presente')m.present++;months.set(key,m);}
  $('jc-ma-monthly').innerHTML=[...months].sort(([a],[b])=>a.localeCompare(b)).map(([key,m])=>{const rate=D.pct(m.present,m.total),label=new Intl.DateTimeFormat('es-ES',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-01T12:00Z'));return '<div class="jc-ma-kind"><div><span>'+E(label)+'</span><span>'+m.present+' / '+m.total+' · '+fmt(rate)+'</span></div><div class="jc-ma-bar"><span style="width:'+rate+'%"></span></div></div>';}).join('');
  for(const id of ['jc-ma-kind','jc-ma-state'])$(id).onchange=()=>{limit=20;renderHistory();};renderHistory();
 }
 function renderHistory(){
  if(!result)return;const kind=$('jc-ma-kind').value,state=$('jc-ma-state').value;
  const list=result.activity.filter(a=>(kind==='all'||a.event.tipo===kind)&&(state==='all'||a.estado===state));
  $('jc-ma-history').innerHTML='<p class="muted">'+list.length+' actividades</p>'+list.slice(0,limit).map(a=>'<article class="jc-ma-event"><div><strong>'+E(a.event.titulo)+'</strong><p class="muted">'+E(B.fecha(a.event.inicio))+' · '+E(types[a.event.tipo]||a.event.tipo)+'</p>'+(a.acceso==='cuenta'&&a.event.tipo!=='ensayo'?'<small>Respuesta: '+E(a.respuesta==='voy'?'Voy':a.respuesta==='no_voy'?'No voy':'Sin responder')+'</small>':'')+'</div><div class="jc-ma-event-actions"><span class="jc-ma-state" data-state="'+E(a.estado)+'">'+E(states[a.estado]||a.estado)+'</span><button type="button" data-ma-event="'+E(a.event.id)+'">Ver evento</button></div></article>').join('')+(list.length>limit?'<button type="button" id="jc-ma-more">Mostrar más</button>':'');
 }
 window.JCMemberActivity={open};
})();