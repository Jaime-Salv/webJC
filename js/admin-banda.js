(() => {
 const B=JCBanda,E=B.escape;
 let manualMembers=[],manualAttendance=[];let events=[],members=[],profiles=[],extras=[],responses=[],attendance=[],roster=[],selected=null,manualUser=null,qrEvent=null,qrTimer=null,qrDeadline=0,qrBusy=false;
 const $=id=>document.getElementById(id);
 const INSTRUMENTOS=Object.freeze(["Flauta","Oboe","Fagot","Clarinete","Requinto","Saxofón","Saxofón alto","Saxofón tenor","Saxofón barítono","Trompeta","Trompeta/Fliscorno","Corneta","Trompa","Trombón","Bombardino","Tuba","Percusión","Tambor"]);
 function setInstrument(select,value){
  const actual=String(value||'').trim();
  const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const canonical=INSTRUMENTOS.find(s=>norm(s)===norm(actual));
  select.replaceChildren(new Option('Selecciona un instrumento',''),...INSTRUMENTOS.map(s=>new Option(s,s)));
  if(actual&&!canonical)select.add(new Option(actual+' (registro anterior)',actual));
  select.value=canonical||actual;
 }
 const instrumentAt=(row,current)=>window.JCAttendanceData.instrumentAt(row,current);
 const origin=a=>!a?'Ficha actual':a.instrumento_referencia?'Referencia sin verificar':'Al registrar';
 const member=id=>members.find(x=>x.usuario_id===id);
 const name=id=>member(id)?.nombre||profiles.find(x=>x.id===id)?.nombre_completo||profiles.find(x=>x.id===id)?.username||'Sin nombre';
 const instrument=id=>member(id)?.instrumento||'Sin instrumento';
 async function run(fn){try{await fn();}catch(e){B.notice(e.message,true);}}
 let lastLoad=0,loadPending=null;
 async function load(){
  // Serializa las recargas para no mezclar respuestas de una edición y un sondeo.
  const previous=loadPending;
  const task=(async()=>{if(previous)await previous.catch(()=>{});await loadData();lastLoad=Date.now();})();
  loadPending=task;try{return await task;}finally{if(loadPending===task)loadPending=null;}
 }
 async function ensureLoaded(){if(loadPending)await loadPending;else if(Date.now()-lastLoad>15000)await load();}
 async function loadData() {
  [events,members,profiles,extras]=await Promise.all([B.query('banda_eventos',q=>q.order('inicio')),B.query('banda_fichas'),B.query('perfiles',q=>q.order('username')),B.query('banda_detalles')]);
  const [finales,conciertosArchivados]=await Promise.all([B.query('maestro_procesiones',q=>q.eq('estado','Finalizada').order('fecha',{ascending:false})),B.query('conciertos',q=>q.eq('archivado',true))]);
   events.forEach(e=>{e.finalizado=conciertosArchivados.some(c=>e.concierto_id&&String(c.id_concierto)===String(e.concierto_id))||finales.some(p=>(e.procesion_id&&String(p.id_procesion)===String(e.procesion_id))||(e.concierto_id&&String(p.concierto_id)===String(e.concierto_id)));e.extra=extras.find(d=>d.evento_id===e.id)||{};e.convocatoria=e.extra.convocatoria||e.inicio;});
  let manualError=false;try{manualMembers=await pinRpc('listar');renderManualMembers();}catch(err){manualError=true;console.warn('Fichas manuales:',err);}renderDirectory(manualError);paintEvents();recentCards();document.dispatchEvent(new CustomEvent('jc:dashboard',{detail:{events:events.map(({id,titulo,tipo,inicio,fin,estado,finalizado,lugar,convocatoria})=>({id,titulo,tipo,inicio,fin,estado,finalizado,lugar,convocatoria})),registered:profiles.filter(p=>p.es_musico===true||p.rol==='musico').length,manual:manualError?null:manualMembers.filter(m=>m.activo).length}}));const stats=document.getElementById('jc-admin-quick-stats');if(stats){const upcoming=events.filter(e=>e.estado!=='cancelado'&&Date.parse(e.fin)>Date.now());stats.innerHTML=[['Próximas actividades',upcoming.length],['Ensayos',upcoming.filter(e=>e.tipo==='ensayo').length],['Otras convocatorias',upcoming.filter(e=>e.tipo!=='ensayo').length]].map(([label,n])=>`<div class="jc-admin-stat"><strong>${n}</strong><span>${label}</span></div>`).join('');}if(selected)await details(selected);
 }
 let eventLimit=25;
 function recentCards(){
  const grid=$('ba-events').closest('.grid');
  if(!$('jc-roll')){
   grid.before(document.createElement('details'));
   const tools=grid.previousElementSibling;
   tools.id='jc-roll-tools';
   tools.innerHTML='<summary>Gestionar convocatorias, QR y correcciones</summary>';
   tools.append($('bp-today').closest('section.panel'),grid);
   tools.insertAdjacentHTML('afterend','<section id="jc-roll"><h3>Últimos 20 eventos</h3><div></div></section>');
   document.addEventListener('jc:attendance-changed',recentCards);
  }
  const host=$('jc-roll').lastElementChild;
  const recent=events.filter(e=>e.estado==='publicado'&&Date.parse(e.inicio)<=Date.now())
   .sort((a,b)=>Date.parse(b.inicio)-Date.parse(a.inicio)).slice(0,20);
  const markup=recent.map(e=>`<details data-roll="${E(e.id)}"><summary><span><small>${E(B.fecha(e.inicio))} · ${e.tipo==='ensayo'?'Ensayo':e.tipo==='extraordinario'?'Evento interno':'Actuación'}</small><strong>${E(e.titulo)}</strong></span></summary><div aria-live="polite"></div></details>`).join('')||'<p class="muted">Todavía no hay eventos celebrados.</p>';
  if(host.dataset.markup===markup){
   for(const card of host.querySelectorAll('details[open]'))showPresent(card);
   return;
  }
  const open=new Set([...host.querySelectorAll('details[open]')].map(c=>c.dataset.roll));
  host.dataset.markup=markup;
  host.innerHTML=markup;
  for(const card of host.querySelectorAll('details')){
   card.ontoggle=()=>{if(card.open)showPresent(card);};
   card.open=open.has(card.dataset.roll);
  }
 }
 async function showPresent(card){
  const id=card.dataset.roll,body=card.lastElementChild,request=Symbol();
  card.request=request;
  if(!body.children.length)body.textContent='Consultando fichajes…';
  try{
   const [registered,pins]=await Promise.all([
    B.query('banda_asistencias',q=>q.eq('evento_id',id).eq('estado','presente')),
    pinRpc('asistencias',{evento_id:id})
   ]);
   if(card.request!==request||!card.isConnected)return;
   const groups=new Map(),seen=new Set();
   function add(key,label,raw){
    if(seen.has(key))return;
    seen.add(key);
    const value=raw?.trim()||'Sin instrumento';
    const group=INSTRUMENTOS.find(i=>normalizeEvent(i)===normalizeEvent(value))||value;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(label||'Sin nombre');
   }
   for(const a of registered)if(a.estado==='presente')add('u'+a.usuario_id,name(a.usuario_id),instrumentAt(a,instrument(a.usuario_id)));
   for(const a of pins)if(a.estado==='presente'){
    const m=manualMembers.find(m=>m.id===a.musico_id);
    if(!m)throw Error('Ficha PIN no disponible');
    add('p'+m.id,m.nombre,instrumentAt(a,m.instrumento));
   }
   const rank=i=>i==='Sin instrumento'?Infinity:INSTRUMENTOS.includes(i)?INSTRUMENTOS.indexOf(i):100;
   const compare=(a,b)=>a.localeCompare(b,'es',{sensitivity:'base'});
   const blocks=[...groups].sort(([a],[b])=>rank(a)-rank(b)||compare(a,b)).map(([i,names])=>
    `<section><h4>${E(i)} · ${names.length}</h4><ul>${names.sort(compare).map(n=>'<li>'+E(n)+'</li>').join('')}</ul></section>`);
   body.innerHTML=seen.size?`<b>${seen.size} ${seen.size===1?'asistente':'asistentes'}</b>`+blocks.join('')+([...registered,...pins].some(a=>a.instrumento_referencia)?'<p class="muted">Hay instrumentos de referencia sin confirmar para este evento.</p>':''):'<p>Sin asistencias registradas.</p>';
  }catch(err){
   if(card.request!==request)return;
   body.innerHTML='<p>No se pudo consultar la lista completa.</p><button type="button">Reintentar</button>';
   body.lastElementChild.onclick=()=>showPresent(card);
  }
 }
 const normalizeEvent=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function paintEvents() {
  const q=normalizeEvent($('jc-event-search')?.value.trim());
  const list=events.filter(e=>normalizeEvent(e.titulo+' '+e.lugar).includes(q)).filter(e=>$('ba-kind').value==='all'||e.tipo===$('ba-kind').value).filter(e=>$('ba-filter').value==='all'||e.estado!=='cancelado'&&Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)>=Date.now());
  if($('ba-filter').value==='all')list.sort((a,b)=>Date.parse(b.inicio)-Date.parse(a.inicio));
  if($('jc-event-count'))$('jc-event-count').textContent=list.length+' actividades · '+Math.min(eventLimit,list.length)+' visibles';
  $('ba-events').innerHTML=list.slice(0,eventLimit).map(e=>`<article class="event ${e.id===selected?'selected':''}" style="margin-bottom:12px"><span class="badge">${e.tipo==='ensayo'?'Ensayo':e.tipo==='extraordinario'?'Extraordinario · Privado':'Actuación'}</span>${e.finalizado?' <span class="badge">Finalizada</span>':''}${e.estado==='cancelado'?' <span class="badge warn">Cancelado</span>':''}<h3>${E(e.titulo)}</h3><p class="muted">${B.fecha(e.inicio)}<br>${E(e.lugar)}</p><div class="row"><button data-select="${e.id}" type="button">Respuestas y asistencia</button><button type="button" class="primary" data-qr="${e.id}" ${e.estado==='cancelado'||Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)<=Date.now()?'disabled':''}>QR de fichaje</button></div></article>`) .join('')||'<p class="muted">No hay actividades que coincidan con los filtros.</p>';
  if(list.length>eventLimit)$('ba-events').insertAdjacentHTML('beforeend','<button type="button" id="jc-events-more">Mostrar más actividades</button>');
 }
 let detailGeneration=0;
 async function details(id) {
  const generation=++detailGeneration;
  const ev=events.find(e=>e.id===id);if(!ev)throw Error('No se encuentra la convocatoria. Actualiza la agenda.');
  selected=id;const previousHost=$('ba-detail'),expanded=previousHost.dataset.eventId===id?[...previousHost.querySelectorAll('details')].map(d=>d.open):[];
  const [detailData,manualData,manualRoster]=await Promise.all([Promise.all([B.query('banda_convocados',q=>q.eq('evento_id',id)),B.query('banda_respuestas',q=>q.eq('evento_id',id)),B.query('banda_asistencias',q=>q.eq('evento_id',id))]),pinRpc('asistencias',{evento_id:id}),B.query('banda_convocados_manuales',q=>q.eq('evento_id',id))]);
  if(selected!==id||generation!==detailGeneration)return;[roster,responses,attendance]=detailData;if(!Array.isArray(manualData))throw Error('No se han podido consultar los fichajes PIN.');manualAttendance=manualData; $('ba-detail').dataset.eventId=id;
  const grouped=new Map();
  roster.forEach(c=>{const label=instrumentAt(attendance.find(x=>x.usuario_id===c.usuario_id),instrument(c.usuario_id)).trim().replace(/\s+/g,' ')||'Sin instrumento',key=label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
   if(!grouped.has(key))grouped.set(key,{label,total:0,voy:[],no:[],pending:[]});
   const group=grouped.get(key),r=responses.find(x=>x.usuario_id===c.usuario_id);group.total++;group[r?.respuesta==='voy'?'voy':r?.respuesta==='no_voy'?'no':'pending'].push(name(c.usuario_id));
  });
  for(const [label,needed] of Object.entries(ev.extra?.objetivos||{})){const key=JCPortal.normal(label);if(!grouped.has(key))grouped.set(key,{label,total:0,voy:[],no:[],pending:[]});grouped.get(key).objetivo=Number(needed);}
  const forecast=[...grouped.values()].sort((a,b)=>a.label.localeCompare(b.label,'es',{sensitivity:'base'})).map(g=>`<section class="ba-instrument"><h4>${E(g.label)} <span class="muted">${g.total} músico${g.total===1?'':'s'}</span></h4>${g.objetivo!=null?`<p class="bp-coverage ${g.voy.length<g.objetivo?'short':''}">Objetivo: ${g.objetivo} · Confirmados: ${g.voy.length} · Faltan: ${Math.max(0,g.objetivo-g.voy.length)}</p>`:''}<div class="ba-instrument-columns">${[['voy','Voy'],['no','No voy'],['pending','Sin responder']].map(([key,label])=>`<div class="ba-instrument-status" data-forecast-status="${key}"><h5>${label} <span class="badge">${g[key].length}</span></h5>${g[key].length?`<ul>${g[key].sort((a,b)=>a.localeCompare(b,'es',{sensitivity:'base'})).map(n=>`<li>${E(n)}</li>`).join('')}</ul>`:'<p class="muted">Nadie</p>'}</div>`).join('')}</div></section>`).join('')||'<p class="muted">Todavía no hay músicos convocados.</p>';
  const rehearsal=ev.tipo==='ensayo';
  const voy=responses.filter(r=>r.respuesta==='voy').length,no=responses.filter(r=>r.respuesta==='no_voy').length,pres=attendance.filter(a=>a.estado==='presente').length+manualAttendance.filter(a=>a.estado==='presente').length;
  $('ba-detail').innerHTML=`<h2>${E(ev.titulo)}</h2><p class="muted">${B.fecha(ev.inicio)} · ${E(ev.lugar)}</p><div class="jc-detail-summary">${rehearsal?'<p class="muted">Ensayo sin confirmación previa. Solo se registra la asistencia.</p>':`<div class="stat"><b>${voy}</b>Voy</div><div class="stat"><b>${no}</b>No voy</div><div class="stat"><b>${roster.length-responses.length}</b>Sin responder</div>`}<div class="stat"><b>${pres}</b>Presentes</div></div><p class="muted">Fichaje: ${ev.fichaje_abierto&&Date.parse(ev.abierto_hasta)>Date.now()?'abierto hasta '+B.fecha(ev.abierto_hasta):'cerrado'}.</p><p class="muted">El QR de asistencia está disponible desde ${B.fecha(Date.parse(ev.convocatoria||ev.inicio)-2*60*60*1000)} hasta ${B.fecha(Date.parse(ev.fin)+(ev.tipo==='ensayo'?1800000:0))}. Con cuenta se ficha automáticamente; sin cuenta se introduce el PIN personal tras escanear. Cada evento tiene un QR único que permanece igual y puede imprimirse.</p><div class="jc-event-primary"><button type="button" data-jc-route="agenda">← Agenda</button><button data-action="open" class="primary" ${ev.estado==='cancelado'||Date.parse(ev.fin)+(ev.tipo==='ensayo'?1800000:0)<=Date.now()?'disabled':''}>Mostrar QR de fichaje</button><button data-action="edit">Editar convocatoria</button>${ev.concierto_id||ev.procesion_id?`${ev.finalizado?'':`<button data-action="start-live">${ev.concierto_id?'Pasar al historial':'Empezar directo'}</button>`}<button data-action="source">Editar publicación</button>`:''}</div><div class="jc-detail-tools"><details><summary>Más acciones del evento</summary><div class="row"><button data-action="convocar">Añadir nuevos músicos</button><button data-action="close">Cerrar fichaje</button><button data-action="export">Exportar CSV</button><button data-action="cancel" ${ev.estado==='cancelado'?'disabled':''}>Cancelar evento</button></div></details></div><section id="bp-event-extra"></section>${rehearsal?'':`<details class="jc-detail-people"><summary>Previsión por instrumento · Ver desglose</summary><div id="ba-instrument-forecast">${forecast}</div></details>`}<details class="jc-detail-people"><summary>Listado de músicos (${roster.length}) · Abrir fichajes y revisiones</summary><p class="muted">«Sin fichaje» no es una ausencia confirmada. Revisa los casos pendientes. La lista se actualiza automáticamente.</p><div class="table-scroll"><table><thead><tr><th>Músico</th><th>Confirmación</th><th>Asistencia</th><th>Revisión</th></tr></thead><tbody>${roster.slice().sort((a,b)=>(instrument(a.usuario_id)+name(a.usuario_id)).localeCompare(instrument(b.usuario_id)+name(b.usuario_id),'es')).map(c=>{
   const r=responses.find(x=>x.usuario_id===c.usuario_id),a=attendance.find(x=>x.usuario_id===c.usuario_id);
   return `<tr><td>${E(name(c.usuario_id))}<br><small>${E(instrumentAt(a,instrument(c.usuario_id)))}</small></td><td>${rehearsal?'No requerida':r?(r.respuesta==='voy'?'Voy':'No voy'):'Sin responder'}${r?`<br><small>${B.fecha(r.actualizado_en)}</small>`:''}</td><td><span class="badge ${a?.estado==='presente'?'good':a?.estado==='incidencia'?'warn':''}">${E(B.asistencia(a))}</span>${a?`<br><small>${B.fecha(a.registrado_en)} · ${E(a.metodo)}</small>${a.motivo?`<p class="muted">${E(a.motivo)}</p>`:''}`:''}</td><td><button data-manual="${c.usuario_id}">Revisar</button></td></tr>`;
  }).join('')}</tbody></table></div></details><details><summary>Historial de cambios del evento</summary><div id="ba-audit">Cargando…</div></details>`;
  const manualRosterMap=new Map(manualRoster.map(x=>[x.musico_id,x]));
  const manualListed=manualMembers.filter(m=>manualRosterMap.has(m.id)||manualAttendance.some(a=>a.musico_id===m.id));
  const manualRows=manualListed.sort((a,b)=>(a.instrumento+a.nombre).localeCompare(b.instrumento+b.nombre,'es')).map(m=>{
    const a=manualAttendance.find(x=>x.musico_id===m.id);
    return `<tr><td>${E(m.nombre)}<br><small>${E(instrumentAt(a,manualRosterMap.get(m.id)?.instrumento))} · Sin cuenta</small></td><td><span class="badge ${a?.estado==='presente'?'good':''}">${E(a?B.asistencia(a):'Sin fichaje')}</span>${a?'<br><small>'+B.fecha(a.registrado_en)+' · '+E(a.metodo)+'</small>':''}</td><td><button type="button" data-pin-review="${m.id}">Revisar</button></td></tr>`;
   }).join('');
  $('ba-detail').insertAdjacentHTML('beforeend',`<details class="jc-detail-people"><summary>Músicos sin cuenta (${manualListed.length}) · Fichajes PIN</summary><p class="muted">El fichaje normal se realiza mediante QR y PIN. Las correcciones son revisiones administrativas. Los eventos antiguos sin convocatoria PIN documentada solo muestran fichajes registrados.</p><div class="table-scroll"><table><thead><tr><th>Músico</th><th>Asistencia</th><th>Revisión</th></tr></thead><tbody>${manualRows}</tbody></table></div>${manualMembers.filter(m=>!manualListed.includes(m)).length?`<details><summary>Registrar una revisión de otro músico PIN</summary>${manualMembers.filter(m=>!manualListed.includes(m)).map(m=>`<button type="button" data-pin-review="${m.id}">${E(m.nombre)}</button>`).join('')}</details>`:''}</details>`);
  $('ba-detail').querySelectorAll('details').forEach((d,i)=>{if(expanded[i])d.open=true;});
  paintEvents();
  ev.memberNames=Object.fromEntries(roster.map(c=>[c.usuario_id,name(c.usuario_id)]));document.dispatchEvent(new CustomEvent('banda:detalle',{detail:ev}));
  const auditHost=$('ba-audit'),auditPanel=auditHost.closest('details');
  const loadAudit=async()=>{if(!auditPanel.open||auditHost.dataset.loaded)return;auditHost.dataset.loaded='1';try{
  const {data:audit,error}=await clienteSupabase.from('banda_auditoria').select('*').eq('evento_id',id).order('creado_en',{ascending:false}).limit(100);if(error)throw error;
  if(selected!==id||generation!==detailGeneration||!auditHost.isConnected)return;
  auditHost.innerHTML=(audit||[]).map(a=>`<p class="muted">${B.fecha(a.creado_en)} · ${E(name(a.actor_id))} · ${E(a.accion)}${a.usuario_id?' · '+E(name(a.usuario_id)):''}${a.detalle?.motivo?' · '+E(a.detalle.motivo):''}</p>`).join('')||'Sin cambios.';}catch(err){delete auditHost.dataset.loaded;auditHost.textContent='No se ha podido cargar el historial. Cierra y vuelve a abrir para reintentar.';}};
  auditPanel.addEventListener('toggle',loadAudit);if(auditPanel.open)loadAudit();
 }
 function edit(ev) {
  const panel=$('ba-editor');const destination=document.querySelector('[data-operation-panel="'+(ev?'control':'agenda')+'"]');if(destination)destination.appendChild(panel);window.JCBandaNavigate?.open(ev?'control':'agenda');
  const f=$('ba-form');f.reset();f.elements.id.value=ev?.id||'';
  if(ev){for(const k of ['titulo','tipo','lugar','notas'])f.elements[k].value=ev[k]??'';for(const k of ['inicio','fin','limite_respuesta'])f.elements[k].value=B.localInput(ev[k]);}
  const linked=ev&&(ev.concierto_id||ev.procesion_id);
  for(const k of ['titulo','inicio','fin','lugar'])f.elements[k].readOnly=!!linked;
  f.elements.tipo.value=ev?.tipo||'extraordinario';f.elements.tipo.disabled=true; $('ba-deadline-label').hidden=ev?.tipo==='ensayo';
  $('ba-source-info').hidden=!linked;$('ba-source-info').textContent=linked?'Actuación vinculada a una publicación. Fecha, título y lugar se editan en su ficha pública. Aquí puedes ajustar el plazo de respuesta y las notas privadas.':'';
  $('ba-editor-title').textContent=ev?'Ajustes de convocatoria':'Nuevo evento extraordinario · Privado';$('ba-editor').hidden=false;$('ba-editor').scrollIntoView({behavior:'smooth'});f.elements.titulo.focus();
 }
 function stopQr(){clearInterval(qrTimer);qrTimer=null;$('ba-qr-image').innerHTML='';qrDeadline=0;qrEvent=null;$('ba-qr-print').disabled=true;}
 async function refreshQr() {
  if(!qrEvent||qrBusy)return;qrBusy=true;$('ba-qr-image').innerHTML='';$('ba-qr-error').hidden=true;$('ba-qr-print').disabled=true;
  try {
   const data=await B.rpc('qr',{evento_id:qrEvent});
   if(!$('ba-qr-dialog').open)return;
   if(typeof qrcode!=='function')throw Error('No se ha podido cargar el generador QR. Recarga la página.');
   const url=new URL('/templates/fichaje.html',location.origin);url.hash=new URLSearchParams({evento:qrEvent,token:data.token}).toString();
   const qr=qrcode(0,'M');qr.addData(url.href);qr.make();$('ba-qr-image').innerHTML=qr.createSvgTag({cellSize:5,margin:4,scalable:true});
   const evento=events.find(e=>e.id===qrEvent);
    qrDeadline=data.fijo?0:performance.now()+(Date.parse(data.expira)-Date.parse(data.servidor));
    $('ba-qr-count').textContent=data.fijo?'QR fijo de este evento. Puedes imprimirlo y colocarlo en la entrada. Solo permite fichar durante el horario autorizado.':'';
    $('ba-qr-print').disabled=!evento;
  }catch(e){$('ba-qr-error').textContent=e.message;$('ba-qr-error').hidden=false;qrDeadline=0;$('ba-qr-count').textContent='QR no disponible. Pulsa renovar.';}
  finally{qrBusy=false;}
 }
 async function openQr(id=selected){
  const ev=events.find(e=>e.id===id);if(!ev)throw Error('No se encuentra la convocatoria. Actualiza el listado.');
  if(ev.estado==='cancelado'||Date.parse(ev.fin)+(ev.tipo==='ensayo'?1800000:0)<=Date.now())throw Error('No se puede abrir el fichaje de un evento cancelado o fuera de su ventana de asistencia.');
  const momentoApertura=Date.parse(ev.convocatoria||ev.inicio)-2*60*60*1000;
  if(Date.now()>=momentoApertura) await B.rpc('abrir',{evento_id:id});
  qrEvent=id;$('ba-qr-title').textContent=ev.titulo+' · '+ev.lugar;
  $('ba-qr-dialog').showModal();await refreshQr();
  clearInterval(qrTimer);

  await load();}
 function exportCsv(){const ev=events.find(e=>e.id===selected);B.csv([['Evento','Inicio (Madrid)','Músico','Instrumento','Origen del instrumento','Confirmación','Respuesta registrada','Asistencia','Método','Registro de llegada','Última revisión','Revisado por','Motivo'],...roster.map(c=>{const r=responses.find(x=>x.usuario_id===c.usuario_id),a=attendance.find(x=>x.usuario_id===c.usuario_id);return [ev.titulo,B.fecha(ev.inicio),name(c.usuario_id),instrumentAt(a,instrument(c.usuario_id)),origin(a),ev.tipo==='ensayo'?'No requerida':r?.respuesta||'Sin responder',r?B.fecha(r.actualizado_en):'',B.asistencia(a),a?.metodo||'',a?B.fecha(a.registrado_en):'',a?B.fecha(a.actualizado_en):'',a?.revisado_por?name(a.revisado_por):'',a?.motivo||''];}),...manualMembers.filter(m=>m.activo).map(m=>{const a=manualAttendance.find(x=>x.musico_id===m.id);return [ev.titulo,B.fecha(ev.inicio),m.nombre,instrumentAt(a,m.instrumento),origin(a),ev.tipo==='ensayo'?'No requerida':'Sin respuesta (sin cuenta)','',a?B.asistencia(a):'Sin fichaje',a?.metodo||'',a?B.fecha(a.registrado_en):'',a?B.fecha(a.actualizado_en):'',a?.revisado_por?name(a.revisado_por):'',a?.motivo||''];})],`asistencia-${ev.tipo}-${B.dia(ev.inicio)}.csv`);}

 const pinRpc=async(action,data={})=>{const {data:result,error}=await clienteSupabase.rpc('banda_pin_admin',{p_accion:action,p_datos:data});if(error)throw error;return result;};
 function renderDirectory(manualError){
  const host=$('jc-member-directory');if(!host)return;
  const query=$('jc-member-search'),filter=$('jc-member-filter');
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const people=[
   ...profiles.filter(p=>p.es_musico===true||p.rol==='musico').map(p=>({id:p.id,nombre:name(p.id),instrumento:instrument(p.id),type:'registered',active:true})),
   ...manualMembers.map(m=>({id:m.id,nombre:m.nombre,instrumento:m.instrumento,type:'manual',active:!!m.activo,pin:!!m.tiene_pin}))
  ].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es',{sensitivity:'base'}));
  for(const person of people){
   const f=person.type==='registered'?member(person.id):person;
   person.pending=!f?'Sin ficha':[
    !f.nombre?.trim() && 'nombre', !f.instrumento?.trim() && 'instrumento'
   ].filter(Boolean).join(' e ');
  }
  const pending=people.filter(p=>p.pending).length;
  const option=filter.querySelector('option[value="pending"]');
  if(option)option.textContent='Fichas pendientes ('+pending+')';
  const paint=()=>{
   const q=norm(query.value),kind=filter.value;
   const rows=people.filter(p=>(kind==='all'||kind==='pending'&&p.pending||kind==='active'&&p.active||kind===p.type)&&norm(p.nombre+' '+p.instrumento).includes(q));
   host.innerHTML=(manualError?'<p class="notice error">No se han podido actualizar los músicos sin cuenta. Reintenta con Actualizar.</p>':'')+'<p class="muted" role="status">'+rows.length+' fichas · '+pending+' pendientes en total'+(manualError?' · listado parcial':'')+'</p>'+
    (rows.map(p=>'<article class="jc-member-card"><div><h3>'+E(p.nombre)+'</h3>'+(p.pending?'<span class="badge">'+(p.pending==='Sin ficha'?'Sin ficha':'Pendiente de '+E(p.pending))+'</span>':'')+'<p class="muted">'+E(p.instrumento||'Sin instrumento')+' · '+(p.type==='registered'?'Con cuenta':p.active?'Sin cuenta':'Inactivo')+'</p></div><div class="row">'+(p.type==='registered'?'<button type="button" data-jc-member="'+E(p.id)+'">Editar ficha</button>':'<button type="button" data-jc-manual="'+E(p.id)+'">Editar ficha</button><button type="button" data-jc-pin="'+E(p.id)+'">'+(p.pin?'Cambiar PIN':'Asignar PIN')+'</button>')+'<button type="button" class="jc-member-activity-button" data-jc-activity="'+E(p.id)+'" data-jc-access="'+E(p.type)+'">Ver actividad</button></div></article>').join('')||'<p class="muted">No hay fichas que coincidan.</p>');
  };
  query.oninput=paint;filter.onchange=paint;
  host.onclick=e=>{const b=e.target.closest('button');if(!b)return;run(async()=>{if(b.dataset.jcActivity){const person=people.find(p=>String(p.id)===b.dataset.jcActivity&&p.type===b.dataset.jcAccess);if(person)window.JCMemberActivity.open(person);}else if(b.dataset.jcMember)await memberEdit(b.dataset.jcMember);else if(b.dataset.jcManual)openManualForm(b.dataset.jcManual);else if(b.dataset.jcPin)await editPin(b.dataset.jcPin);});};
  paint();host.closest('[data-operation-panel]').classList.add('jc-directory-ready');
 }
 function renderManualMembers(){
  const target=$('ba-manual-members');if(!target)return;
  target.innerHTML=manualMembers.map(m=>`<tr><td>${E(m.nombre)}<br><small>${E(m.instrumento)}</small></td><td>${m.activo?'Activo':'Inactivo'}</td><td>${m.tiene_pin?'Configurado':'Pendiente'}</td><td><button type="button" data-mm-edit="${m.id}">Editar ficha</button> <button type="button" data-mm-pin="${m.id}">Cambiar PIN</button></td></tr>`).join('')||'<tr><td colspan="4">Todavía no hay músicos sin cuenta.</td></tr>';
 }
 function openManualForm(id=null){
  const m=manualMembers.find(x=>x.id===id),f=$('ba-mm-form');f.reset();f.elements.id.value=m?.id||'';
  f.elements.nombre.value=m?.nombre||'';setInstrument(f.elements.instrumento,m?.instrumento);f.elements.incorporacion.value=m?.incorporacion||'';
  f.elements.activo.checked=m?.activo!==false;
  $('ba-mm-title').textContent=m?'Editar ficha sin cuenta':'Crear músico sin cuenta';$('ba-mm-dialog').showModal();
 }
 async function editPin(id){
  const m=manualMembers.find(x=>x.id===id);if(!m)throw Error('Músico no encontrado.');
  const f=$('ba-mm-pin-form');f.reset();f.elements.id.value=m.id;
  $('ba-mm-pin-title').textContent=m.tiene_pin?'Cambiar PIN personal':'Asignar PIN personal';
  $('ba-mm-pin-name').textContent=m.nombre+' · '+m.instrumento;
  $('ba-mm-pin-dialog').showModal();
  f.elements.pin.focus();
 }
 async function reviewManual(id){
  const m=manualMembers.find(x=>x.id===id),a=manualAttendance.find(x=>x.musico_id===id);
  if(!m)return;const f=$('ba-mm-review-form');f.reset();f.elements.id.value=id;f.elements.estado.value=a?.estado||'presente';$('ba-mm-review-name').textContent=m.nombre;$('ba-mm-review-dialog').showModal();
 }
 async function memberEdit(id){members=await B.query('banda_fichas');const f=$('ba-member-form'),m=member(id);f.reset();f.elements.usuario_id.value=id;f.elements.nombre.value=m?.nombre||profiles.find(p=>p.id===id)?.nombre_completo||'';setInstrument(f.elements.instrumento,m?.instrumento);f.elements.incorporacion.value=m?.incorporacion||'';$('ba-member-error').hidden=true;$('ba-member-dialog').showModal();}
 document.addEventListener('admin:ready',()=>run(async()=>{
  $('ba-mm-create').onclick=()=>openManualForm();
  $('ba-manual-members').addEventListener('click',e=>run(async()=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mmEdit)openManualForm(b.dataset.mmEdit);
    if(b.dataset.mmPin)await editPin(b.dataset.mmPin);
  }));
  $('ba-mm-form').onsubmit=e=>{e.preventDefault();run(async()=>{
    const f=e.target,b=f.querySelector('[type="submit"]');b.disabled=true;
    try{const v=Object.fromEntries(new FormData(f));v.activo=f.elements.activo.checked;
      const saved=await pinRpc('guardar',v);$('ba-mm-dialog').close();await load();document.dispatchEvent(new Event('jc:attendance-changed'));
      B.notice(v.id?'Ficha actualizada.':'Ficha creada. Ahora asigna su PIN.');
      if(!v.id)await editPin(saved.id);
    }finally{b.disabled=false;}
  });};
  $('ba-mm-pin-form').onsubmit=e=>{e.preventDefault();run(async()=>{
    const f=e.target,b=f.querySelector('[type="submit"]');b.disabled=true;
    try{const v=Object.fromEntries(new FormData(f));
      await pinRpc('pin',v);$('ba-mm-pin-dialog').close();await load();
      B.notice('PIN actualizado. Comunícaselo al músico de forma privada.');
    }finally{b.disabled=false;}
  });};
  $('ba-mm-review-form').onsubmit=e=>{e.preventDefault();run(async()=>{
    const f=e.target,b=f.querySelector('[type="submit"]');b.disabled=true;
    try{await pinRpc('revisar',{...Object.fromEntries(new FormData(f)),evento_id:selected});
    $('ba-mm-review-dialog').close();await details(selected);document.dispatchEvent(new Event('jc:attendance-changed'));B.notice('Revisión guardada.');
    }finally{b.disabled=false;}
  });};
  $('ba-editor-close').onclick=()=>$('ba-editor').hidden=true;
  $('ba-create-extra').onclick=()=>edit(null);
  $('ba-refresh').onclick=()=>run(load);const resetEvents=()=>{eventLimit=25;paintEvents();};$('ba-filter').onchange=resetEvents;$('ba-kind').onchange=resetEvents;$('jc-event-search')?.addEventListener('input',resetEvents);
  $('ba-events').onclick=e=>{if(e.target.closest('#jc-events-more')){eventLimit+=25;paintEvents();return;}const b=e.target.closest('[data-select],[data-qr]');if(!b)return;run(async()=>{b.disabled=true;try{const id=b.dataset.qr||b.dataset.select;await details(id);if(b.dataset.qr)await openQr(id);else $('ba-detail').scrollIntoView({behavior:'smooth',block:'start'});}finally{if(b.isConnected)b.disabled=false;}});};
  document.addEventListener('banda:select',e=>run(async()=>{await ensureLoaded();$("jc-roll-tools").open=true;await details(e.detail);$('ba-detail').scrollIntoView({behavior:'smooth',block:'start'});}));
  document.addEventListener('banda:qr-evento',e=>run(async()=>{await ensureLoaded();$("jc-roll-tools").open=true;await details(e.detail);await openQr(e.detail);}));
  document.addEventListener('banda:qr-publicacion',e=>run(async()=>{document.querySelector('[data-admin-target="banda"]').click();await load();const ev=events.find(x=>e.detail.concierto_id?String(x.concierto_id)===String(e.detail.concierto_id):String(x.procesion_id)===String(e.detail.procesion_id));if(!ev)throw Error('Publica primero la actuación con fecha, inicio, fin y lugar para generar su convocatoria y QR de asistencia.');await details(ev.id);await openQr(ev.id);}));
  $('ba-form').onsubmit=e=>{e.preventDefault();run(async()=>{const b=e.submitter;b.disabled=true;try{const data=Object.fromEntries(new FormData(e.target));data.tipo=events.find(ev=>ev.id===data.id)?.tipo||'extraordinario';for(const k of ['inicio','fin','limite_respuesta'])data[k]=B.madridISO(data[k]);const r=await B.rpc('evento',data);selected=r.id;$('ba-editor').hidden=true;if(data.tipo==='extraordinario'){$('ba-kind').value='extraordinario';$('ba-filter').value='upcoming';}await load();document.dispatchEvent(new Event('agenda:refresh'));B.notice('Convocatoria guardada.');}finally{b.disabled=false;}});};
  $('ba-detail').onclick=e=>run(async()=>{const b=e.target.closest('button');if(!b)return;
   if(b.dataset.pinReview){await reviewManual(b.dataset.pinReview);return;}
   if(b.dataset.manual){manualUser=b.dataset.manual;const a=attendance.find(x=>x.usuario_id===manualUser);$('ba-manual-name').textContent=name(manualUser);$('ba-manual-form').reset();$('ba-manual-form').elements.estado.value=a?.estado||'presente';$('ba-manual-error').hidden=true;$('ba-manual-dialog').showModal();return;}
   const act=b.dataset.action;if(!act)return;b.disabled=true;
   try{if(act==='start-live'){document.dispatchEvent(new CustomEvent('agenda:start-live',{detail:{evento_id:selected,button:b}}));return;}else if(act==='source'){const ev=events.find(e=>e.id===selected);if(ev.concierto_id){document.querySelector('[data-admin-target="conciertos"]').click();await cargarConciertosAdmin();$('select-concierto-admin').value=ev.concierto_id;seleccionarConciertoAdmin();}else document.dispatchEvent(new CustomEvent('agenda:edit-procession',{detail:ev.procesion_id}));}else if(act==='edit')edit(events.find(e=>e.id===selected));else if(act==='export')exportCsv();else if(act==='open')await openQr();else{if(act==='cancel'&&!confirm('¿Cancelar esta convocatoria? Se conservarán las respuestas y el historial.'))return;await B.rpc({convocar:'convocar',close:'cerrar',cancel:'cancelar'}[act],{evento_id:selected});await load();document.dispatchEvent(new Event('agenda:refresh'));B.notice('Convocatoria actualizada.');}}finally{b.disabled=false;}
  });
  $('ba-qr-stop').onclick=async e=>{const id=qrEvent,b=e.currentTarget;if(!id)return;b.disabled=true;try{await B.rpc('cerrar',{evento_id:id});$('ba-qr-dialog').close();await load();B.notice('Fichaje cerrado. El QR ya no permite registrar llegadas.');}catch(err){$('ba-qr-error').textContent=err.message;$('ba-qr-error').hidden=false;}finally{b.disabled=false;}};
  $('ba-qr-hide').onclick=()=>$('ba-qr-dialog').close();$('ba-qr-dialog').addEventListener('close',stopQr);$('ba-qr-retry').onclick=()=>run(refreshQr);
  $('ba-qr-print').onclick=()=>{
   const ev=events.find(e=>e.id===qrEvent),svg=$('ba-qr-image').querySelector('svg');
   if(!ev||!svg){B.notice('Abre primero el QR del evento para imprimirlo.',true);return;}
   const popup=window.open('','_blank','width=800,height=1000');
   if(!popup){B.notice('El navegador ha bloqueado la impresión. Permite las ventanas emergentes e inténtalo otra vez.',true);return;}
   const title=E(ev.titulo),place=E(ev.lugar),date=E(B.fecha(ev.inicio)),end=E(B.fecha(ev.fin));
   popup.document.open();
   popup.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>QR de asistencia</title><style>
    @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;text-align:center;color:#111;margin:0;padding:18px}
    h1{font-size:27px;margin:22px 0 12px}h2{font-size:21px;margin:0 0 12px}.info{font-size:17px;line-height:1.6}
    svg{display:block;width:95mm!important;height:95mm!important;margin:22px auto;max-width:100%}
    .notice{font-size:15px;max-width:480px;margin:15px auto;line-height:1.55}
    .print{padding:12px 22px;margin-bottom:20px;border:0;border-radius:8px;background:#d4af37;font-weight:bold}
    @media print{.print{display:none}body{padding:0}}
   </style></head><body><button class="print" onclick="window.print()">Imprimir</button>
   <h1>BANDA DE MÚSICA JULIÁN CERDÁN</h1><h2>${title}</h2>
   <div class="info"><strong>${date}</strong><br>Fin: ${end}<br>${place}</div>
   ${svg.outerHTML}
   <p class="notice">Escanea este código. Con cuenta, el fichaje es automático. Sin cuenta, introduce tu PIN.
   Código exclusivo de este evento. El registro solo está disponible durante el horario habilitado.</p>
   </body></html>`);
   popup.document.close();popup.focus();
  };
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
  for(const [form,action,dialog,errorId] of [['ba-manual-form','manual','ba-manual-dialog','ba-manual-error'],['ba-member-form','perfil','ba-member-dialog','ba-member-error']]) {
   $(form).onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const data=Object.fromEntries(new FormData(e.target));if(action==='manual'){data.usuario_id=manualUser;data.evento_id=selected;}await B.rpc(action,data);$(dialog).close();await load();document.dispatchEvent(new Event('jc:attendance-changed'));B.notice('Cambios guardados.');}catch(err){$(errorId).textContent=err.message;$(errorId).hidden=false;}finally{b.disabled=false;}};
  }
  $('tabla-usuarios-admin').addEventListener('click',e=>{const b=e.target.closest('[data-member-edit]');if(b)run(()=>memberEdit(b.dataset.memberEdit));});
  document.addEventListener('agenda:refresh',()=>run(load));
  await load();
  const autoRefresh=()=>{if(loadPending||document.hidden||!document.querySelector('[data-admin-view="banda"].activa')||document.querySelector('[data-operation-panel="control"]')?.hidden||!$('ba-editor').hidden||document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select'))return;run(load);};
  setInterval(autoRefresh,30000);document.addEventListener('visibilitychange',autoRefresh);document.addEventListener('jc:operation',e=>{if(e.detail==='control'&&Date.now()-lastLoad>30000)autoRefresh();});
 }));
})();
