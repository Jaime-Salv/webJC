(() => {
 const B=JCBanda,E=B.escape,$=id=>document.getElementById(id);
 const views=['resumen','perfil','ensayos','calendario','confirmaciones','asistencias','escanear'];
 let auth,events=[],responses=[],attendance=[],profile=null,selectedDay=null,currentView='resumen',focusedEvent=null,loading=false,historyExpanded=false,checkinBusy=false;
 const today=B.dia(new Date());let year=Number(today.slice(0,4)),month=Number(today.slice(5,7))-1;
 const incoming=new URLSearchParams(location.hash.slice(1));
 const checkin={evento_id:incoming.get('evento'),token:incoming.get('token')};
 if(checkin.token)history.replaceState(null,'',location.pathname);
 const checkinMessage=(title,message,success=false)=>{
  const dialog=$('portal-checkin-dialog');$('portal-checkin-dialog-title').textContent=title;
  $('portal-checkin-dialog-text').textContent=message;
  dialog.dataset.success=String(success);
  if(!dialog.open)dialog.showModal();
 };
 const autoCheckin=async()=>{
  if(checkinBusy||!checkin.token||!auth?.musico)return;
  checkinBusy=true;
  try{
   if(!navigator.onLine)throw Error('Necesitas conexión para registrar la asistencia.');
   const ev=events.find(x=>x.id===checkin.evento_id);
   if(!ev)throw Error('El evento del QR no es accesible para tu usuario.');
   const old=attended(ev.id);
   if(old){checkinMessage('Asistencia ya registrada',ev.titulo+' · '+B.asistencia(old),old.estado==='presente');return;}
   $('portal-checkin-state').textContent='Registrando asistencia automáticamente…';
   const result=await B.rpc('fichar',{...checkin});
   await load();
   const present=result?.estado==='presente';
   checkinMessage(present?'¡Has fichado correctamente!':'Fichaje pendiente de revisión',present?'Tu asistencia a «'+ev.titulo+'» se ha registrado correctamente.':'La lectura del QR se ha guardado, pero la asistencia tiene una incidencia que debe revisar administración.',present);
   cameraStatus(present?'Asistencia registrada correctamente.':'Incidencia registrada. Contacta con administración.',!present);
  }catch(error){
   cameraStatus(error.message,true);
   checkinMessage('No se ha podido fichar',error.message,false);
  }finally{checkinBusy=false;paintCheckin();}
 };
 const empty=(title,detail)=>`<div class="portal-empty"><strong>${E(title)}</strong><p>${E(detail)}</p></div>`;
 const response=id=>responses.find(x=>x.evento_id===id);
 const attended=id=>attendance.find(x=>x.evento_id===id);
 const upcoming=()=>events.filter(e=>Date.parse(e.fin)>=Date.now()&&e.estado!=='cancelado'&&!e.finalizado);
 const pending=()=>auth?.musico?upcoming().filter(e=>e.tipo!=='ensayo'&&Date.parse(e.limite_respuesta)>=Date.now()&&!response(e.id)):[];
 const cameraStatus=(text,error=false)=>{$('portal-camera-status').textContent=text;$('portal-camera-status').dataset.error=String(error);};
 const reader=JCQRScanner.create({video:$('portal-camera'),onRead:acceptQR,onStatus:cameraStatus,onState:state=>{
  $('portal-camera-start').disabled=state==='starting'||state==='reading'||!auth?.musico;
  $('portal-camera-start').hidden=state==='scanning';$('portal-camera-stop').hidden=!['scanning','starting'].includes(state);
  $('portal-camera-placeholder').hidden=state==='scanning';
 }});
 function view(name,writeHash=true) {
  if(name==='avisos')name='perfil';
  if(!views.includes(name))name='resumen';
  if(name!==currentView)B.notice('');
  if(currentView==='escanear'&&name!=='escanear')reader.stop();
  currentView=name;
  $('jc-title').textContent=({perfil:'Mi perfil',escanear:'Fichar QR',calendario:'Agenda',asistencias:'Historial',ensayos:'Ensayos',confirmaciones:'Convocatorias'})[name]||'Mi actividad';
  $('banda-identidad').hidden=name!=='resumen';
  document.querySelectorAll('[data-portal-panel]').forEach(p=>p.hidden=p.dataset.portalPanel!==name);
  document.querySelectorAll('.portal-tools [data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===name)));
  const nav=document.querySelector('.portal-tools'),active=nav.querySelector('[aria-pressed="true"]');if(active)nav.scrollLeft=active.offsetLeft-nav.offsetLeft-nav.clientWidth/2+active.clientWidth/2;
  if(writeHash)history.replaceState(null,'',location.pathname+'#'+name);
 }
 function eventCard(ev,interactive=true,prefix='') {
  const r=response(ev.id),a=attended(ev.id),cancelled=ev.estado==='cancelado';
  const closed=cancelled||Date.now()>Date.parse(ev.limite_respuesta)||Date.now()>=Date.parse(ev.fin);
  const map=ev.extra?.encuentro||ev.lugar;
  return `<article class="event" id="${prefix||(interactive?'ev':'day')}-${ev.id}"><div class="portal-event-top"><span class="badge">${ev.tipo==='ensayo'?'Ensayo':ev.tipo==='extraordinario'?'Extraordinario · Privado':'Actuación'}</span>${cancelled?'<span class="badge warn">Cancelado</span>':''}${ev.tipo!=='ensayo'&&!r&&!closed?'<span class="badge warn">Por confirmar</span>':''}</div><h3>${E(ev.titulo)}</h3><time>${B.fecha(ev.extra?.convocatoria||ev.inicio)} → ${new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(ev.fin))}</time><p class="portal-event-location">${E(ev.lugar)}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(map)}" target="_blank" rel="noopener noreferrer">Cómo llegar ↗</a></p>${JCPortal.info(ev)}${ev.notas?`<p class="notes">${E(ev.notas)}</p>`:''}${interactive&&ev.tipo==='ensayo'?'<p class="muted">No requiere confirmación previa. Registra tu llegada con el QR del ensayo.</p>':interactive?`<p class="muted">${closed?'Plazo cerrado':'Responde hasta '+B.fecha(ev.limite_respuesta)}</p><div class="portal-response-row"><button data-response="voy" data-event="${ev.id}" aria-pressed="${r?.respuesta==='voy'}" ${closed||!auth.musico||!navigator.onLine?'disabled':''}>Asistiré</button><button data-response="no_voy" data-event="${ev.id}" aria-pressed="${r?.respuesta==='no_voy'}" ${closed||!auth.musico||!navigator.onLine?'disabled':''}>No asistiré</button></div><p class="portal-response-label"><span>${r?(r.respuesta==='voy'?'Confirmado: voy':'Confirmado: no voy'):'Sin responder'}</span>${r?` · <time>${B.fecha(r.actualizado_en)}</time>`:''}</p>`:`<button type="button" data-open-event="${ev.id}">Ver convocatoria</button>`}${interactive?JCPortal.reason(ev,r,auth):''}<div class="portal-event-footer">Asistencia: <b>${E(B.asistencia(a))}</b>${ev.fichaje_abierto&&Date.parse(ev.abierto_hasta)>Date.now()&&!cancelled?`<button type="button" data-view="escanear" class="portal-event-checkin">Escanear QR</button>`:''}</div></article>`;
 }
 function paintSummary() {
  const waiting=pending();
  const ids=new Set(waiting.map(e=>e.id));
  $('jc-pending').hidden=!waiting.length;
  $('jc-replies').innerHTML=waiting.map(e=>eventCard(e,true,'reply')).join('');
  const feed=$('jc-feed');
  const opened=new Set([...feed.querySelectorAll('details[open]')].map(el=>el.dataset.id));
  const next=upcoming().filter(e=>!ids.has(e.id)).slice(0,5);
  feed.innerHTML=next.map(e=>{
   const r=response(e.id);
   const state=e.tipo==='ensayo'?'Ensayo':r?(r.respuesta==='voy'?'Asistiré':'No asistiré'):'Sin respuesta';
   return `<details class="jc-item" data-id="${E(e.id)}" ${opened.has(String(e.id))?'open':''}>
    <summary><span>${E(e.titulo)}<small>${B.fecha(e.extra?.convocatoria||e.inicio)} · ${E(e.lugar||'')}</small></span><strong>${state}</strong></summary>
    ${eventCard(e,true,'agenda')}</details>`;
  }).join('')||empty(waiting.length?'Sin otras actividades':'Sin próximas actividades','Puedes consultar otras fechas en el calendario.');
  const aviso=$('jc-ficha-aviso');
  if(aviso){
   const faltan=[!profile?.nombre?.trim() && 'nombre', !profile?.instrumento?.trim() && 'instrumento'].filter(Boolean);
   aviso.hidden=!auth.musico || !faltan.length;
   if(!aviso.hidden) $('jc-ficha-falta').textContent='Añade tu '+faltan.join(' e ')+'. Puedes fichar por QR mientras tanto.';
  }
  $('portal-profile').innerHTML=`<p class="portal-profile-name">${E(profile?.nombre||auth.profile.username||'Completa tu nombre')}</p><p class="portal-profile-detail">${E(profile?.instrumento||'Instrumento pendiente')}${profile?.incorporacion?`<br>En la banda desde ${E(profile.incorporacion)}`:''}</p>${!profile?.nombre||!profile?.instrumento?'<p class="muted">Completa tu nombre e instrumento para que administración pueda identificarte.</p>':''}`;
 }
 function paintCalendar() {
  $('banda-mes').textContent=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month,1)));
  let html=['L','M','X','J','V','S','D'].map(d=>`<div class="weekday">${d}</div>`).join('');
  const offset=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7;html+='<div class="day empty" aria-hidden="true"></div>'.repeat(offset);
  for(let d=1;d<=new Date(Date.UTC(year,month+1,0)).getUTCDate();d++){
   const key=`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
   const es=events.filter(e=>($('portal-calendar-kind').value==='all'||e.tipo===$('portal-calendar-kind').value)&&B.dia(e.extra?.convocatoria||e.inicio)===key&&e.estado!=='cancelado');
   html+=`<button type="button" class="day ${key===today?'today':''} ${key===selectedDay?'chosen':''}" data-day="${key}" aria-pressed="${key===selectedDay}" aria-label="${d}, ${es.length} convocatoria${es.length===1?'':'s'}"><span class="day-number">${d}</span><span class="day-dots">${es.slice(0,3).map(e=>`<span class="legend-dot ${e.tipo==='ensayo'?'rehearsal':'performance'}"></span>`).join('')}${es.length>3?'<small>+</small>':''}</span>${es[0]?`<span class="day-event-title">${E(es[0].titulo)}</span>`:''}</button>`;
  }
  $('banda-calendar').innerHTML=html;
  const prefix=`${year}-${String(month+1).padStart(2,'0')}`;
  const selected=events.filter(e=>$('portal-calendar-kind').value==='all'||e.tipo===$('portal-calendar-kind').value).filter(e=>selectedDay?B.dia(e.extra?.convocatoria||e.inicio)===selectedDay:B.dia(e.extra?.convocatoria||e.inicio).startsWith(prefix));
  $('banda-day-events').innerHTML=selected.map(e=>eventCard(e,false)).join('')||empty('No hay convocatorias',selectedDay?'No hay eventos para el día seleccionado.':'No hay convocatorias en este mes.');
  $('banda-day-title').textContent=selectedDay?`Convocatorias · ${selectedDay.split('-').reverse().join('/')}`:'Convocatorias del mes';$('banda-all').hidden=!selectedDay;
 }
 function paintConfirmations() {
  const filter=$('portal-event-filter').value,search=$('portal-event-search').value.trim().toLocaleLowerCase('es');
  const list=events.filter(e=>e.tipo!=='ensayo').filter(e=>focusedEvent?e.id===focusedEvent:Date.parse(e.fin)>=Date.now()).filter(e=>filter==='all'||(filter==='pending'?pending().some(p=>p.id===e.id):e.tipo===filter)).filter(e=>!search||(e.titulo+' '+e.lugar).toLocaleLowerCase('es').includes(search)).sort((a,b)=>Date.parse(a.extra?.convocatoria||a.inicio)-Date.parse(b.extra?.convocatoria||b.inicio));
  $('banda-events').innerHTML=list.map(e=>eventCard(e)).join('')||empty('No hay convocatorias en esta selección',filter==='pending'?'Has respondido a todas las convocatorias abiertas.':'Prueba con otro filtro o espera a que se publique una nueva convocatoria.');
 }
 function paintRehearsals(){
  const list=events.filter(e=>e.tipo==='ensayo'&&(focusedEvent?e.id===focusedEvent:Date.parse(e.fin)>=Date.now()&&!e.finalizado)).sort((a,b)=>Date.parse(a.inicio)-Date.parse(b.inicio));
  $('banda-rehearsals').innerHTML=list.map(e=>`<article class="panel"><div class="row"><div><strong>${B.fecha(e.inicio)}</strong><p class="muted">${E(e.titulo)} · ${E(e.lugar)} · Fin: ${new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(e.fin))}</p></div>${e.estado==='cancelado'?'<span class="badge warn">Cancelado</span>':e.fichaje_abierto&&Date.parse(e.abierto_hasta)>Date.now()?'<button type="button" data-view="escanear">Escanear QR y fichar</button>':''}</div></article>`).join('')||empty('Sin próximos ensayos','Consulta aquí las fechas y ficha con el QR al llegar.');
 }
 function paintHistory() {
  const season=e=>{const d=B.dia(new Date(e.inicio));return Number(d.slice(0,4))-(Number(d.slice(5,7))<9?1:0);};
  const select=$('jc-season'),kind=$('jc-kind').value;
  const previous=select.value;
  select.innerHTML='<option value="">Todas</option>'+[...new Set(events.map(season))].sort((a,b)=>b-a).map(y=>`<option value="${y}">${y} / ${y+1}</option>`).join('');
  select.value=previous;
  const all=events.filter(e=>(!select.value||season(e)===Number(select.value))&&(!kind||kind===e.tipo)&&(!$('jc-issues').checked||attended(e.id)?.estado==='incidencia')).filter(e=>e.finalizado||Date.parse(e.inicio)<=Date.now()||attended(e.id)).slice().reverse();const list=historyExpanded?all:all.slice(0,8);
  $('banda-history').innerHTML=list.map(e=>{
   const a=attended(e.id),status=e.estado==='cancelado'?'Cancelado':B.asistencia(a);
   return `<article class="portal-history-item"><div><h3>${E(e.titulo)}</h3><p class="muted">${B.fecha(e.inicio)} · ${E(e.lugar)}</p>${a?`<p class="portal-history-meta">Registro: ${B.fecha(a.registrado_en)} · ${a.metodo==='qr'?'QR':'Registro manual'}</p>`:''}${a?.motivo?`<p class="portal-history-note">${E(a.motivo)}</p>`:''}${e.justificacion?`<p class="muted">Justificación: ${E(e.justificacion.estado)}</p>`:''}</div><span class="badge ${a?.estado==='presente'?'good':a?.estado==='incidencia'?'warn':''}">${E(status)}</span>${e.estado!=='cancelado'&&(!a||a.estado==='incidencia')?`<button data-review-copy="${E(e.id)}">Copiar solicitud de revisión</button>`:''}</article>`;
  }).join('')||empty('Sin registros','No hay actividades para esta selección.');if(all.length>8)$('banda-history').insertAdjacentHTML('beforeend',`<button type="button" class="portal-history-more" id="portal-history-toggle">${historyExpanded?'Mostrar solo las 8 más recientes':`Ver historial completo (${all.length})`}</button>`);
 }
 function paint(){paintSummary();paintCalendar();paintConfirmations();paintRehearsals();paintHistory();paintCheckin();}
 function paintCheckin() {
  $('banda-checkin').hidden=!checkin.token;
  if(!checkin.token)return;
  const ev=events.find(e=>e.id===checkin.evento_id);
  if(!ev){$('banda-checkin').hidden=true;cameraStatus('Este QR no corresponde a una convocatoria accesible para tu cuenta.',true);return;}
  $('banda-checkin-event').textContent=`${ev.titulo} · ${B.fecha(ev.inicio)}`;
  const a=attended(ev.id);$('banda-fichar').disabled=!!a||!auth.musico||!navigator.onLine;
  $('banda-fichar').hidden=true;
  $('portal-checkin-state').textContent=a?`Tu registro: ${B.asistencia(a)}.${a.estado==='incidencia'?' Consulta a administración para revisarlo.':''}`:'QR leído. El fichaje se registra automáticamente.';
 }
 async function load() {
  if(loading)return;loading=true;$('banda-refresh').disabled=true;
  try {
   const data=await Promise.all([B.query('banda_eventos',q=>q.order('inicio')),B.query('banda_respuestas',q=>q.eq('usuario_id',auth.user.id)),B.query('banda_asistencias',q=>q.eq('usuario_id',auth.user.id)),B.query('banda_fichas',q=>q.eq('usuario_id',auth.user.id)),B.query('banda_detalles'),B.query('banda_justificaciones',q=>q.eq('usuario_id',auth.user.id))]);
   [events,responses,attendance]=data;const finales=await B.query('maestro_procesiones',q=>q.eq('estado','Finalizada').order('fecha',{ascending:false}));events.forEach(e=>e.finalizado=finales.some(p=>(e.procesion_id&&String(p.id_procesion)===String(e.procesion_id))||(e.concierto_id&&String(p.concierto_id)===String(e.concierto_id))));profile=data[3][0]||null;events.forEach(e=>{e.extra=data[4].find(d=>d.evento_id===e.id)||{};e.justificacion=data[5].find(j=>j.evento_id===e.id)||null;});events.sort((a,b)=>Date.parse(a.extra.convocatoria||a.inicio)-Date.parse(b.extra.convocatoria||b.inicio));paint();document.dispatchEvent(new CustomEvent('portal:ready',{detail:{auth,events}}));
   $('portal-last-update').textContent='Actualizado a las '+new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date())+' · Hora peninsular';
  }finally{loading=false;$('banda-refresh').disabled=!navigator.onLine;}
 }
 async function run(fn){try{await fn();}catch(e){B.notice(e.message,true);}}
 function acceptQR(text) {
  try {
   const parsed=JCQRScanner.parse(text);Object.assign(checkin,parsed);reader.stop();view('escanear');
   cameraStatus('QR leído. Registrando asistencia…');
   run(async()=>{await load();await autoCheckin();});return true;
  }catch(error){checkin.token=null;checkin.evento_id=null;if(auth)paintCheckin();cameraStatus(error.message,true);return false;}
 }
 function route() {
  const p=new URLSearchParams(location.hash.slice(1));
  if(p.get('token')){acceptQR(location.href);return;}
  view(location.hash.slice(1)||'resumen',false);
 }
 document.addEventListener('click',event=>{if(event.target.closest('#portal-history-toggle')){historyExpanded=!historyExpanded;paintHistory();}});
 document.addEventListener('DOMContentLoaded',()=>run(async()=>{
  if(checkin.token)sessionStorage.setItem('jc_banda_return',`/templates/musicos.html#evento=${encodeURIComponent(checkin.evento_id)}&token=${encodeURIComponent(checkin.token)}`);
  auth=await B.access();if(!auth)return;sessionStorage.removeItem('jc_banda_return');
  $('banda-admin-link').hidden=!auth.admin;$('banda-refresh').hidden=false;
  $('banda-identidad').textContent=auth.musico?`Hola, ${auth.profile.username||'músico'}.`:'Acceso de administración. Activa también el permiso Músico para confirmar y fichar personalmente.';
  $('portal-camera-start').disabled=!auth.musico;
  await load();$('banda-content').hidden=false;
  if(checkin.token){view('escanear');cameraStatus('QR leído. Registrando asistencia…');await autoCheckin();}else route();
  onlineState();
 }));
 document.addEventListener('click',event=>{
  const copy=event.target.closest('[data-review-copy]');
  if(copy){
   const ev=events.find(e=>String(e.id)===copy.dataset.reviewCopy);
   if(!ev)return;
   const msg='Hola, soy '+(profile?.nombre||auth.profile.username)+'. ¿Podéis revisar mi asistencia a '+ev.titulo+' ('+B.fecha(ev.inicio)+')? Mi registro figura como '+B.asistencia(attended(ev.id))+'. Gracias.';
   run(async()=>{try{await navigator.clipboard.writeText(msg);copy.textContent='Copiada · Envíala a administración';}catch{prompt('Copia el mensaje para administración',msg);}});
   return;
  }
  const v=event.target.closest('[data-view]');
  if(v&&auth){
   view(v.dataset.view);
   window.scrollTo(0,0);
   if(v.dataset.view==='escanear'&&auth.musico&&!$('portal-camera-start').hidden)$('portal-camera-start').click();
   return;
  }
  const open=event.target.closest('[data-open-event]');if(open){window.scrollTo(0,0);focusedEvent=open.dataset.openEvent;$('portal-event-filter').value='all';$('portal-event-search').value='';if(events.find(e=>e.id===focusedEvent)?.tipo==='ensayo'){paintRehearsals();view('ensayos');}else{paintConfirmations();view('confirmaciones');}return;}
 });
 $('portal-calendar-kind').onchange=paintCalendar;
 $('banda-calendar').addEventListener('click',event=>{const b=event.target.closest('[data-day]');if(b){selectedDay=b.dataset.day;paintCalendar();}});
 for(const id of ['jc-season','jc-kind','jc-issues'])$(id).onchange=()=>{historyExpanded=false;paintHistory();};
 $('jc-logout').onclick=()=>run(async()=>{
  reader.stop();
  const {error}=await clienteSupabase.auth.signOut({scope:'local'});
  if(error)throw error;
  location.replace('../index.html');
 });
 $('banda-content').addEventListener('click',event=>run(async()=>{
  const b=event.target.closest('[data-response]');if(!b)return;if(!navigator.onLine)throw Error('Necesitas conexión para guardar tu respuesta.');const buttons=b.parentElement.querySelectorAll('button');buttons.forEach(x=>x.disabled=true);
  try{await B.rpc('respuesta',{evento_id:b.dataset.event,respuesta:b.dataset.response});await load();B.notice('Tu respuesta ha quedado guardada.');}finally{if(b.isConnected)buttons.forEach(x=>x.disabled=!navigator.onLine);}
 }));

 $('portal-checkin-dialog-close').onclick=()=>$('portal-checkin-dialog').close();
 $('portal-camera-start').onclick=()=>{if(auth?.musico){checkin.token=null;paintCheckin();reader.start();}};
 $('portal-camera-stop').onclick=()=>{reader.stop();cameraStatus('Cámara cerrada. Puedes abrirla de nuevo cuando quieras.');};
 $('portal-qr-image').addEventListener('change',event=>run(async()=>{const file=event.target.files[0];try{await reader.image(file);}catch(error){cameraStatus(error.message,true);}finally{event.target.value='';}}));
 $('portal-qr-submit').onclick=()=>acceptQR($('portal-qr-link').value);
 $('portal-scan-again').onclick=()=>{B.notice('');checkin.token=null;checkin.evento_id=null;paintCheckin();cameraStatus('Pulsa Abrir cámara para leer el QR actual.');$('portal-camera-stage').scrollIntoView({behavior:'smooth',block:'start'});};
 for(const [id,delta] of [['banda-prev',-1],['banda-next',1]])$(id).onclick=()=>{const date=new Date(Date.UTC(year,month+delta,1));year=date.getUTCFullYear();month=date.getUTCMonth();selectedDay=null;paintCalendar();};
 $('banda-hoy').onclick=()=>{year=Number(today.slice(0,4));month=Number(today.slice(5,7))-1;selectedDay=null;paintCalendar();};$('banda-all').onclick=()=>{selectedDay=null;paintCalendar();};
 for(const id of ['portal-event-filter','portal-event-search'])$(id).addEventListener(id.endsWith('search')?'input':'change',()=>{focusedEvent=null;paintConfirmations();});
 $('banda-refresh').onclick=()=>run(load);
 function onlineState(){$('portal-offline').hidden=navigator.onLine;$('banda-refresh').disabled=!navigator.onLine||loading;if(auth){paintSummary();paintConfirmations();paintCheckin();}}
 window.addEventListener('online',onlineState);window.addEventListener('offline',onlineState);
 window.addEventListener('hashchange',()=>{if(auth)route();});window.addEventListener('popstate',()=>{if(auth)route();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){reader.stop();cameraStatus('Cámara pausada. Pulsa Abrir cámara para continuar.');}});
 window.addEventListener('pagehide',()=>reader.stop());
 const autoRefresh=()=>{if(auth&&!document.hidden&&!loading&&currentView!=='escanear'&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,textarea,select'))run(load);};
 setInterval(autoRefresh,30000);document.addEventListener('visibilitychange',autoRefresh);
})();
