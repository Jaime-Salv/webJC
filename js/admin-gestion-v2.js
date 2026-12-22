/* JC Gestión v2 — capa de navegación. Conserva IDs, formularios y RPC existentes. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const routes=[
  {id:'inicio',label:'Inicio',icon:'⌂',view:'resumen'},
  {id:'agenda',label:'Agenda',icon:'▦',view:'banda',op:'agenda'},
  {id:'musicos',label:'Músicos',icon:'♙',view:'banda',op:'miembros'},
  {id:'asistencia',label:'Asistencia',icon:'✓',view:'banda',op:'control'},
  {id:'musical',label:'Área musical',icon:'♫',view:'catalogo'},
  {id:'estadisticas',label:'Estadísticas',icon:'▥',view:'banda',op:'estadisticas'},
  {id:'directo',label:'Directo',icon:'●',view:'directo'},
  {id:'configuracion',label:'Configuración',icon:'⚙',view:'usuarios'}
 ];
 let current='inicio',routing=false,ready=false,more=false;
 const original=(view)=>document.querySelector('[data-admin-target="'+view+'"]');
 const operation=(op)=>document.querySelector('.jc-operations-tabs [data-section="'+op+'"]');
 const routeById=id=>routes.find(r=>r.id===id);
 const routeByOp=op=>op==='historial'||op==='informes'?'estadisticas':routes.find(r=>r.op===op)?.id||'agenda';
 const mobileIcon={
  inicio:'M3 11 12 3l9 8v10h-6v-7H9v7H3Z',
  agenda:'M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
  musicos:'M15 21v-2a6 6 0 0 0-12 0v2M9 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4a4 4 0 0 1 0 7m1 3q5 1 5 7',
  asistencia:'M8 5H4v16h16V5h-4M8 3h8v4H8z M8 14l3 3 6-7',
  mas:'M4 6h16M4 12h16M4 18h16'
 };
 const iconFor=id=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+mobileIcon[id]+'"/></svg>';
 const mobileButton=r=>'<button type="button" data-jc-route="'+r.id+'">'+iconFor(r.id)+'<span>'+r.label+'</span></button>';
 const menuButton=r=>'<button type="button" data-jc-route="'+r.id+'"><span aria-hidden="true">'+r.icon+'</span><span>'+r.label+'</span></button>';
 const setMore=open=>{more=open;$('jc-mobile-shade').hidden=!open;$('jc-more-menu').hidden=!open;$('jc-more-toggle').setAttribute('aria-expanded',String(open));};
 function sync(id,op=null,write=true){
  const r=routeById(id);if(!r)return;current=id;
  document.querySelectorAll('[data-jc-route]').forEach(b=>{if(b.dataset.jcRoute===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  $('jc-more-toggle').classList.toggle('jc-current',!routes.slice(0,4).some(x=>x.id===id));
  const root=document.querySelector('[data-admin-view="banda"]'),header=root.querySelector('.admin-view-header');
  if(r.view==='banda'){
   header.querySelector('h1').textContent=r.label;
   header.querySelector('p').textContent={agenda:'Organiza y programa las actividades de la banda.',musicos:'Fichas y acceso de todos los músicos.',asistencia:'Consulta convocatorias, fichajes y revisiones.',estadisticas:'Historial, análisis y exportación.'}[id];
  }
  $('jc-stats-nav').hidden=id!=='estadisticas';
  $('jc-stats-nav').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.jcOp===(op||r.op))));
  if(write){const active=document.querySelector('.admin-view.activa')?.dataset.adminView;const hash=['conciertos','repertorios','temporadas'].includes(active)?active:id==='estadisticas'&&op&&op!=='estadisticas'?id+'/'+op:id;history.replaceState({},'',location.pathname+location.search+'#'+hash);}
 }
 function go(id,op=null){
  const r=routeById(id);if(!r)return;
  routing=true;
  try{
   original(r.view)?.click();
   if(r.op)operation(op||r.op)?.click();
   sync(id,op||r.op);
   setMore(false);
  }finally{routing=false;}
 }
 function launch(kind){
  if(kind==='concierto'){abrirNuevoConciertoDesdeBanda();return;}
  go('agenda');
  if(kind==='ensayo'){$('agenda-rehearsal').scrollIntoView({block:'start'});$('agenda-rehearsal').elements.fecha.focus({preventScroll:true});}
  if(kind==='procesion')$('agenda-new-procession').click();
  if(kind==='extraordinario')$('ba-create-extra').click();
 }
 function eventAction(id,qr){
  go('asistencia');
  $('ba-kind').value='all';$('ba-filter').value='all';if($('jc-event-search'))$('jc-event-search').value='';$('ba-kind').dispatchEvent(new Event('change'));
  document.dispatchEvent(new CustomEvent(qr?'banda:qr-evento':'banda:select',{detail:id}));
 }
 function dashboard(data){
  const next=$('jc-next-event'),recent=$('jc-recent-event');if(!next||!recent)return;
  const list=data.events.filter(e=>e.estado!=='cancelado');
  const deadline=e=>Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0);
  const upcoming=list.filter(e=>deadline(e)>Date.now()).sort((a,b)=>Date.parse(a.inicio)-Date.parse(b.inicio));
  const past=list.filter(e=>deadline(e)<=Date.now()).sort((a,b)=>Date.parse(b.fin)-Date.parse(a.fin));
  $('jc-count-members').textContent=data.manual===null?data.registered+' registrados · PIN no disponible':String(data.registered+data.manual);
  $('jc-count-events').textContent=String(upcoming.length);
  const fill=(host,e,qr)=>{
   host.replaceChildren();
   if(!e){host.textContent=qr?'No hay actividades próximas.':'No hay actividades finalizadas.';return;}
   const h=document.createElement('h3');h.textContent=e.titulo;
   const p=document.createElement('p');p.className='muted';p.textContent=JCBanda.fecha(e.inicio)+' · '+(e.lugar||'Lugar sin indicar');
   const row=document.createElement('div');row.className='jc-v2-actions';
   const detail=document.createElement('button');detail.type='button';detail.textContent=qr?'Ver convocatoria':'Revisar asistencia';detail.onclick=()=>eventAction(e.id,false);row.append(detail);
   if(qr){const b=document.createElement('button');b.type='button';b.className='jc-v2-primary';b.textContent='Mostrar QR';b.onclick=()=>eventAction(e.id,true);row.prepend(b);}
   host.append(h,p,row);
  };
  fill(next,upcoming[0],true);fill(recent,past[0],false);
 }
 function mountPermissionFilters(){
  const host=$('tabla-usuarios-admin');if(!host||$('jc-permission-search'))return;
  host.insertAdjacentHTML('beforebegin','<div class="jc-v2-filters"><label for="jc-permission-search">Buscar usuario o correo</label><input type="search" id="jc-permission-search" placeholder="Nombre o correo"><label for="jc-permission-role">Permisos</label><select id="jc-permission-role"><option value="all">Todos</option><option value="admin">Administradores</option><option value="musico">Músicos</option><option value="public">Público general</option></select><p class="muted" id="jc-permission-count" role="status"></p></div>');
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function filter(){
   const q=normalize($('jc-permission-search').value.trim()),role=$('jc-permission-role').value;
   const rows=[...host.querySelectorAll('tbody tr')];let count=0;
   for(const row of rows){
    const admin=!!row.querySelector('[data-permiso-admin]')?.checked,musico=!!row.querySelector('[data-permiso-musico]')?.checked;
    const match=normalize([...row.cells].slice(0,2).map(c=>c.textContent).join(' ')).includes(q)&&(role==='all'||role==='admin'&&admin||role==='musico'&&musico||role==='public'&&!admin&&!musico);
    row.hidden=!match;if(match)count++;
   }
   $('jc-permission-count').textContent=rows.length?count+' de '+rows.length+' usuarios':'';
  }
  $('jc-permission-search').addEventListener('input',filter);$('jc-permission-role').addEventListener('change',filter);
  new MutationObserver(filter).observe(host,{childList:true});filter();
 }
 function mountAttendanceFilters(){
  const host=$('ba-detail');if(!host)return;
  let previous='',query='',status='all',access='all';
  function mountFilters(){
   const heading=host.querySelector('h2'),tables=[...host.querySelectorAll('.jc-detail-people table')];
   if(!heading||!tables.length||$('jc-attendance-search'))return;
   const event=host.dataset.eventId||heading.textContent;
   if(event!==previous){previous=event;query='';status='all';access='all';}
   const target=tables[0].closest('details');if(!target)return;
   target.insertAdjacentHTML('beforebegin','<section class="jc-v2-card jc-attendance-filters"><h3>Revisar asistencia</h3><div class="jc-v2-filters"><label for="jc-attendance-search">Nombre o instrumento</label><input id="jc-attendance-search" type="search" placeholder="Buscar músico"><label for="jc-attendance-state">Estado</label><select id="jc-attendance-state"><option value="all">Todos</option><option value="presente">Presentes</option><option value="pending">Sin fichaje</option><option value="other">Otras incidencias o estados</option></select><label for="jc-attendance-access">Tipo de acceso</label><select id="jc-attendance-access"><option value="all">Todos</option><option value="registered">Con cuenta</option><option value="manual">Sin cuenta (PIN)</option></select><button type="button" class="jc-phone-only jc-clear" id="jc-attendance-reset">Limpiar búsqueda y filtros</button><p id="jc-attendance-count" class="muted" role="status"></p></div></section>');
   $('jc-attendance-search').value=query;$('jc-attendance-state').value=status;$('jc-attendance-access').value=access;
   const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   function filter(){
    query=$('jc-attendance-search').value;status=$('jc-attendance-state').value;access=$('jc-attendance-access').value;
    let visible=0,total=0;
    for(const table of tables){
     for(const row of table.querySelectorAll('tbody tr')){
      const manual=!!row.querySelector('[data-pin-review]'),state=norm(row.querySelector('.badge')?.textContent.trim());
      const category=state==='presente'?'presente':state==='sin fichaje'?'pending':'other';
      const match=norm(row.cells[0]?.textContent).includes(norm(query.trim()))&&(status==='all'||status===category)&&(access==='all'||access===(manual?'manual':'registered'));
      row.hidden=!match;total++;if(match)visible++;
      if(match&&(query||status!=='all'||access!=='all'))table.closest('details').open=true;
     }
    }
    $('jc-attendance-count').textContent=visible+' de '+total+' fichas';
   }
   $('jc-attendance-reset').onclick=()=>{
    $('jc-attendance-search').value='';
    $('jc-attendance-state').value='all';
    $('jc-attendance-access').value='all';
    filter();
   };
   $('jc-attendance-search').oninput=filter;$('jc-attendance-state').onchange=filter;$('jc-attendance-access').onchange=filter;filter();
  }
  new MutationObserver(mountFilters).observe(host,{childList:true});mountFilters();
 }
 function mount(){
  if(ready)return;
  const oldNav=document.querySelector('.admin-nav'),root=document.querySelector('[data-admin-view="banda"]'),home=document.querySelector('[data-admin-view="resumen"]');
  if(!oldNav||!root||!home||!operation('agenda'))return;
  const initial=location.hash.slice(1);
  oldNav.insertAdjacentHTML('afterend','<nav id="jc-v2-nav" aria-label="Administración">'+routes.map(menuButton).join('')+'</nav><nav id="jc-mobile-nav" aria-label="Administración móvil">'+routes.slice(0,4).map(mobileButton).join('')+'<button type="button" id="jc-more-toggle" aria-expanded="false" aria-controls="jc-more-menu">'+iconFor('mas')+'<span>Más</span></button></nav><div id="jc-mobile-shade" hidden aria-hidden="true"></div><nav id="jc-more-menu" aria-label="Más apartados" hidden>'+routes.slice(4).map(menuButton).join('')+'<a href="../index.html">Volver a la web pública</a></nav>');
  root.querySelector('.admin-view-header').insertAdjacentHTML('afterend','<div id="jc-stats-nav" class="jc-v2-actions" hidden><button type="button" data-jc-op="estadisticas">Análisis</button><button type="button" data-jc-op="historial">Historial</button><button type="button" data-jc-op="informes">Exportaciones</button></div>');
  const oldGrid=home.querySelector('.dashboard-grid'),oldActions=home.querySelector('.dashboard-actions');
  oldGrid.insertAdjacentHTML('beforebegin','<div class="jc-v2-home"><div class="jc-v2-overview"><article><span>Músicos</span><strong id="jc-count-members">—</strong></article><article><span>Actividades próximas</span><strong id="jc-count-events">—</strong></article></div><section class="jc-v2-card"><h2>Acciones rápidas</h2><div class="jc-v2-actions"><button class="jc-v2-primary" type="button" data-jc-new="ensayo">Crear ensayo</button><button type="button" data-jc-route="musicos">Gestionar músicos</button><button type="button" data-jc-route="asistencia">Control de asistencia</button><button type="button" data-jc-route="estadisticas">Consultar estadísticas</button><button type="button" data-jc-route="directo" class="jc-phone-only">Gestionar directo</button><button type="button" class="jc-phone-only" data-jc-op="historial">Historial</button></div></section><div class="jc-v2-home-grid"><section class="jc-v2-card"><h2>Próxima actividad</h2><div id="jc-next-event" aria-live="polite">Cargando agenda…</div></section><section class="jc-v2-card"><h2>Última actividad</h2><div id="jc-recent-event" aria-live="polite">Cargando historial…</div></section></div></div>');
  const legacy=document.createElement('details');legacy.className='jc-v2-card jc-legacy-summary';legacy.innerHTML='<summary>Estado de la plataforma y accesos adicionales</summary>';oldGrid.before(legacy);legacy.append(oldGrid,oldActions);
  const agenda=root.querySelector('[data-operation-panel="agenda"]');
  agenda.querySelector('.jc-operation-heading').insertAdjacentHTML('afterend','<section class="jc-v2-card"><h3>Nuevo evento</h3><div class="jc-v2-actions"><button type="button" class="jc-v2-primary" data-jc-new="ensayo">Ensayo</button><button type="button" data-jc-new="procesion">Procesión</button><button type="button" data-jc-new="concierto">Concierto</button><button type="button" data-jc-new="extraordinario">Evento interno</button></div><p class="muted">Cada tipo mantiene sus reglas de publicación, convocatoria y fichaje.</p></section>');
  const common=root.querySelector('.row.between:has(#ba-refresh)');if(common){common.querySelector('button[onclick]')?.setAttribute('hidden','');common.classList.add('jc-common-actions');}
  const member=root.querySelector('[data-operation-panel="miembros"]');
  member.querySelector('.jc-operation-heading').insertAdjacentHTML('afterend','<section class="jc-v2-card"><h3>Directorio de músicos</h3><div class="jc-v2-filters"><label for="jc-member-search">Buscar por nombre o instrumento</label><input id="jc-member-search" type="search" placeholder="Ej. Trompeta"><label for="jc-member-filter">Filtrar por</label><select id="jc-member-filter"><option value="active">Activos</option><option value="pending">Fichas pendientes</option><option value="all">Todos</option><option value="registered">Con cuenta</option><option value="manual">Sin cuenta</option></select></div><div id="jc-member-directory" aria-live="polite">Cargando fichas…</div></section>');
  const catalog=$('ficha-id-marcha');
  if(catalog){
   const parent=catalog.parentElement,oldLabel=catalog.previousElementSibling,oldBtn=catalog.nextElementSibling;
   const search=document.createElement('div');search.className='jc-v2-filters';search.innerHTML='<label for="jc-catalog-search">Buscar por título o compositor</label><input id="jc-catalog-search" type="search" placeholder="Escribe el nombre de una marcha"><label for="jc-catalog-results">Resultados</label><select id="jc-catalog-results" size="5" aria-label="Marchas encontradas"></select><p class="muted" id="jc-catalog-status" role="status"></p>';
   parent.insertBefore(search,oldLabel);
   const advanced=document.createElement('details');advanced.className='jc-v2-card';advanced.innerHTML='<summary>Buscar por ID (opcional)</summary>';parent.insertBefore(advanced,oldLabel);advanced.append(oldLabel,catalog,oldBtn);
   const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   function paintCatalog(){const q=normalize($('jc-catalog-search').value.trim()),all=catalogoCache.filter(m=>normalize(m.titulo+' '+m.autor).includes(q));const sel=$('jc-catalog-results');sel.replaceChildren(...all.slice(0,60).map(m=>new Option(m.titulo+' — '+(m.autor||'Autor sin indicar'),m.id_marcha)));sel.selectedIndex=-1;$('jc-catalog-status').textContent=all.length+' resultados'+(all.length>60?' · afina la búsqueda para ver más':'');}
   $('jc-catalog-search').oninput=paintCatalog;$('jc-catalog-results').onchange=()=>{catalog.value=$('jc-catalog-results').value;buscarMarchaParaFicha();};paintCatalog();
  }
  // Conservar acceso a las secciones que se generan dinámicamente.
  const linkLegacy=(view,label)=>'<button type="button" data-jc-legacy="'+view+'">'+label+'</button>';
  for(const [view,buttons] of [['catalogo',[['repertorios','Gestionar repertorios']]],['repertorios',[['catalogo','Volver al catálogo']]],['usuarios',[['temporadas','Gestionar temporadas']]],['temporadas',[['usuarios','Volver a permisos']]]]){
   const section=document.querySelector('[data-admin-view="'+view+'"]');if(!section)continue;
   (section.querySelector('.admin-view-header')||section.firstElementChild)?.insertAdjacentHTML('afterend','<div class="jc-v2-actions jc-legacy-links">'+buttons.map(([v,label])=>linkLegacy(v,label)).join('')+'</div>');
  }
  document.addEventListener('click',e=>{const btn=e.target.closest('[data-jc-legacy]');if(!btn)return;const v=btn.dataset.jcLegacy;original(v)?.click();sync(['catalogo','repertorios'].includes(v)?'musical':'configuracion');});
  document.querySelector('[data-admin-view="conciertos"] .admin-view-header').insertAdjacentHTML('afterend','<div class="jc-v2-actions"><button type="button" data-jc-route="agenda">← Volver a Agenda</button></div>');
  document.addEventListener('click',e=>{
   const nav=e.target.closest('[data-jc-route]');
   if(nav){
    go(nav.dataset.jcRoute);
    if(nav.closest('#jc-mobile-nav,#jc-more-menu')){
     const title=document.querySelector('.admin-view.activa h1');
     if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
     window.scrollTo({top:0,behavior:'instant'});
    }
    return;
   }
   const create=e.target.closest('[data-jc-new]');if(create){launch(create.dataset.jcNew);return;}
   const sub=e.target.closest('[data-jc-op]');if(sub){go('estadisticas',sub.dataset.jcOp);return;}
   if(e.target.closest('#jc-more-toggle')){
    setMore(!more);
    if(more)$('jc-more-menu').querySelector('button').focus({preventScroll:true});
   }else if(more&&!e.target.closest('#jc-more-menu'))setMore(false);
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&more){setMore(false);$('jc-more-toggle').focus();}});
  document.addEventListener('jc:operation',e=>{if(!routing&&root.classList.contains('activa'))sync(routeByOp(e.detail),e.detail);});
  for(const name of ['banda:select','banda:qr-evento'])document.addEventListener(name,()=>{if(!root.classList.contains('activa'))go('asistencia');});
  document.addEventListener('jc:admin-view',e=>{if(routing)return;const v=e.detail;if(v==='banda'){const op=root.querySelector('.jc-operations-tabs [aria-pressed="true"]')?.dataset.section||'agenda';sync(routeByOp(op),op);}else if(v==='conciertos')sync('agenda');else if(v==='repertorios')sync('musical');else if(v==='temporadas')sync('configuracion');else sync(routes.find(r=>r.view===v)?.id||'inicio');});
  const phone=matchMedia('(max-width:820px)');
  const homeGrid=home.querySelector('.jc-v2-home-grid');
  const overview=home.querySelector('.jc-v2-overview');
  const quick=overview.nextElementSibling;
  const reorder=()=>{
   setMore(false);
   if(phone.matches)overview.before(homeGrid);
   else quick.after(homeGrid);
  };
  reorder();if(phone.addEventListener)phone.addEventListener('change',reorder);else phone.addListener(reorder);
  document.addEventListener('focusin',e=>{
   if(more&&!e.target.closest('#jc-more-toggle,#jc-more-menu'))setMore(false);
  });
  const resetMembers=document.createElement('button');
  resetMembers.type='button';resetMembers.className='jc-phone-only jc-clear';
  resetMembers.textContent='Limpiar búsqueda y filtros';
  resetMembers.onclick=()=>{
   $('jc-member-search').value='';$('jc-member-filter').value='active';
   $('jc-member-filter').dispatchEvent(new Event('change'));
  };
  $('jc-member-filter').after(resetMembers);
  mountPermissionFilters();mountAttendanceFilters();
  document.body.classList.add('jc-gestion-v2');ready=true;
  const brand=document.querySelector('.header-center h2');if(brand)brand.textContent='JC Gestión 2.0';
  if(location.hostname.startsWith('deploy-preview-')){const note=document.createElement('p');note.className='jc-preview-note';note.textContent='Versión de pruebas · Conectada a datos reales: evita cambios ficticios.';document.querySelector('.admin-content').prepend(note);}
  const [id,op]=initial.split('/');
  if(routeById(id))go(id,op==='historial'||op==='informes'?op:null);
  else if(initial==='banda')go('agenda');
  else if(initial==='conciertos')sync('agenda');
  else if(initial==='repertorios'||initial==='temporadas'){original(initial)?.click();sync(initial==='repertorios'?'musical':'configuracion');}
  else go(routes.find(r=>r.view===initial)?.id||'inicio');
 }
 document.addEventListener('jc:dashboard',e=>dashboard(e.detail));
 document.addEventListener('admin:ready',mount);
})();