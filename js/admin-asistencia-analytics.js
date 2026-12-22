/* Histórico y analítica de asistencia. Solo se carga en Admin Músico. */
(() => {
 'use strict';
 const B=window.JCBanda, esc=B.escape, $=id=>document.getElementById(id);
 const tipos={ensayo:'Ensayo',actuacion:'Actuación',extraordinario:'Extraordinario'};
 let busy=false,queued=false,forceNext=false,pendingInspect=null;
 const day=v=>B.dia(v);
 const today=()=>day(new Date());
 const addDay=s=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
 const pct=(n,d)=>d?Math.round(n*1000/d)/10:null;
 const fmt=n=>n==null?'—':String(n).replace('.',',')+' %';
 const kindLabel=k=>tipos[k]||k;
 const compare=(a,b)=>String(a||'').localeCompare(String(b||''),'es',{sensitivity:'base'});
 const enc=s=>encodeURIComponent(String(s));
 const chunk=(a,n=75)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,(i+1)*n));
 const snapshot=(desde,hasta,options)=>window.JCAttendanceData.snapshot(desde,hasta,options);
 const scope=()=>({desde:$('jc-att-from').value,hasta:$('jc-att-to').value,tipo:$('jc-att-kind').value});
 const filter=(data,tipo)=>data.records.filter(r=>tipo==='all'||r.event.tipo===tipo);
 function controls(){
  return '<form id="jc-att-query" class="jc-att-query"><div class="jc-scope-line"><label>Período<select id="jc-att-preset"><option value="year">Este año</option><option value="month">Este mes</option><option value="last">Año anterior</option><option value="compare">Últimos 3 años</option><option value="season">Septiembre–agosto</option><option value="custom">Personalizado</option></select></label><label>Actividad<select id="jc-att-kind"><option value="all">Todas</option><option value="ensayo">Ensayos</option><option value="actuacion">Actuaciones</option><option value="extraordinario">Extraordinarios</option></select></label></div><details id="jc-att-date-box"><summary>Fechas exactas · <span id="jc-att-range"></span></summary><div class="jc-scope-line"><label>Desde<input id="jc-att-from" type="date" required></label><label>Hasta<input id="jc-att-to" type="date" required></label></div><button type="submit" class="primary jc-scope-apply">Aplicar fechas</button></details><div class="jc-scope-status"><span id="jc-att-applied" role="status"></span><button type="button" id="jc-att-reload">Actualizar</button></div><details class="jc-att-method"><summary>Criterios de cálculo</summary><p>Solo eventos finalizados y no cancelados. Sin fichaje no equivale a ausencia confirmada. La tasa de presencia divide las presencias por las convocatorias en el período. La media por evento da el mismo peso a cada evento con convocados. Los músicos PIN se cuentan según la convocatoria guardada para cada evento o el registro de asistencia real. En los eventos antiguos sin convocatoria PIN documentada se incluyen únicamente los registros conocidos; la falta de evidencia no cuenta como ausencia. Las tasas anteriores pueden cambiar por este ajuste. En registros previos al 22/12/2026 y altas tardías, el instrumento puede ser una referencia de ficha sin verificar.</p></details></form>';
 }
 function setPreset(preset,now){
  const y=Number(now.slice(0,4)),month=Number(now.slice(5,7));
  const from=$('jc-att-from'),to=$('jc-att-to');
  if(preset==='custom'){$('jc-att-date-box').open=true;return false;}
  from.value=preset==='month'?now.slice(0,7)+'-01':preset==='last'?String(y-1)+'-01-01':preset==='compare'?String(y-2)+'-01-01':preset==='season'?String(y-(month<9?1:0))+'-09-01':String(y)+'-01-01';
  to.value=preset==='last'?String(y-1)+'-12-31':now;
  $('jc-att-date-box').open=false;
  updateRange();
  return true;
 }
 function updateRange(){$('jc-att-range').textContent=scope().desde+' – '+scope().hasta;}
 function summaryCard(label,value){return '<div class="jc-admin-stat"><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span></div>';}
 function history(records){
  const target=$('jc-att-history');
  if(!records.length){target.innerHTML='<p class="muted">No hay eventos finalizados en este período y categoría. Puedes cambiar las fechas en Estadísticas.</p>';return;}
  const cards=records.slice().reverse().map(r=>{
   const groups=new Map();
   r.rows.forEach(p=>{const key=p.instrumento.trim()||'Sin instrumento';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);});
   const instruments=[...groups].sort((a,b)=>compare(a[0],b[0]));
   const distribution=instruments.map(([inst,people])=>bar(inst,people.filter(p=>p.valor===1).length,people.length)).join('');
   const totalConfirmed=r.rows.filter(p=>p.respuesta==='voy').length,declined=r.rows.filter(p=>p.respuesta==='no_voy').length;
   const registered=r.rows.filter(p=>p.acceso==='cuenta').length,manual=r.total-registered;
   const pending=registered-totalConfirmed-declined;
   const forecast=r.event.tipo==='ensayo'?'':('<section class="jc-att-section"><div class="jc-att-section-title"><h3>Previsión antes del evento</h3><small>Confirmaciones registradas</small></div><div class="jc-att-forecast-cards">'+
    '<div><strong>'+totalConfirmed+'</strong><small>Confirmaron que iban</small></div>'+
    '<div><strong>'+declined+'</strong><small>Indicaron que no iban</small></div>'+
    '<div><strong>'+pending+'</strong><small>Sin respuesta</small></div></div><p class="jc-att-small-note">La previsión solo incluye músicos con cuenta. Los '+manual+' músicos manuales no tienen respuesta registrada por este canal. La previsión refleja las respuestas guardadas.</p></section>');
   const roster=instruments.map(([inst,people])=>'<details class="jc-att-roster-group"><summary><strong>'+esc(inst)+'</strong><span>'+people.filter(p=>p.valor===1).length+' / '+people.length+' presentes</span></summary><div class="jc-att-roster-list">'+people.map(p=>'<div class="jc-att-roster-person"><span>'+esc(p.nombre)+'</span><span class="'+(p.valor===1?'jc-att-present':'jc-att-no-presence')+'">'+(p.valor===1?'Presente':p.estado==='justificada'?'Justificada':p.estado==='ausente'?'Ausente':p.estado==='incidencia'?'Incidencia':'Sin presencia registrada')+'</span></div>').join('')+'</div></details>').join('');
   return '<details class="jc-att-history-event" id="jc-history-'+esc(r.event.id)+'"><summary><div class="jc-att-event-title"><strong>'+esc(r.event.titulo)+'</strong><small>'+esc(B.fecha(r.event.inicio))+' · '+esc(kindLabel(r.event.tipo))+'</small></div><div class="jc-att-history-result"><b>'+fmt(r.coverage)+'</b><small>'+r.yes+' de '+r.total+' presentes</small></div><span class="jc-att-history-chevron" aria-hidden="true">▾</span></summary>'+
    '<div class="jc-att-event-detail"><div class="jc-att-event-kpis">'+
    '<div class="jc-att-kpi"><span class="jc-att-kpi-title">Índice de asistencia</span><strong>'+fmt(r.coverage)+'</strong><div class="jc-att-progress"><span style="width:'+(r.coverage??0)+'%"></span></div></div>'+
    '<div class="jc-att-kpi"><span class="jc-att-kpi-title">Músicos presentes</span><strong>'+r.yes+' / '+r.total+'</strong><small>Presencias registradas entre los convocados</small></div></div>'+
    '<div class="jc-att-split"><section class="jc-att-section"><div class="jc-att-section-title"><h3>Asistencia por instrumento</h3><small>'+instruments.length+' instrumentos</small></div><div class="jc-att-instruments">'+(distribution||'<p class="muted">Sin músicos convocados.</p>')+'</div></section>'+
    '<section class="jc-att-section"><div class="jc-att-section-title"><h3>Músicos convocados</h3><small>Ordenados por instrumento</small></div><div class="jc-att-roster-scroll">'+(roster||'<p class="muted">No hay músicos.</p>')+'</div></section></div>'+forecast+
    '<div class="jc-att-detail-footer"><button type="button" data-att-open="'+esc(r.event.id)+'">Abrir gestión y corregir asistencias</button></div></div></details>';
  }).join('');
  target.innerHTML='<div class="jc-att-dashboard"><section class="jc-att-hero"><div class="jc-att-hero-head"><div><h3>Historial de eventos</h3><p>Selecciona un evento para consultar sus indicadores y el detalle por instrumento.</p></div><div class="jc-att-pill">'+records.length+' eventos</div></div><div class="jc-att-kpi-grid">'+
   '<div class="jc-att-kpi"><span class="jc-att-kpi-title">Asistencia media por evento</span><strong>'+fmt(avg(records))+'</strong><small>Media de porcentajes, cada evento tiene el mismo peso</small></div>'+
   '<div class="jc-att-kpi"><span class="jc-att-kpi-title">Presencias registradas</span><strong>'+records.reduce((n,r)=>n+r.yes,0)+'</strong><small>En '+records.length+' actividades finalizadas</small></div></div></section>'+
   '<div class="jc-att-history-list">'+cards+'</div></div>';
 }
 let excelPromise=null;
 function loadExcel(){
  if(window.XLSX)return Promise.resolve();
  if(excelPromise)return excelPromise;
  excelPromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
   script.onload=()=>window.XLSX?resolve():reject(Error('El módulo Excel no está disponible.'));
   script.onerror=()=>{script.remove();reject(Error('No se ha podido cargar Excel. Vuelve a intentarlo.'));};
   document.head.append(script);
  }).catch(err=>{excelPromise=null;throw err;});
  return excelPromise;
 }
 function matrix(records,range){
  const persons=new Map();records.forEach(r=>r.rows.forEach(p=>persons.set(p.id,persons.has(p.id)&&persons.get(p.id).instrumento!==p.instrumento?{...p,instrumento:'Varios · ver eventos'}:p)));
  const members=[...persons.values()].sort((a,b)=>compare(a.instrumento,b.instrumento)||compare(a.nombre,b.nombre));
  const cells=new Map(records.map(r=>[String(r.event.id),new Map(r.rows.map(p=>[p.id,p]))]));
  const headers=records.map(r=>'<th style="min-width:145px;max-width:220px;white-space:normal" title="'+esc(r.event.titulo)+' · '+esc(B.fecha(r.event.inicio))+'"><strong>'+esc(r.event.titulo)+'</strong><small style="display:block">'+esc(day(r.event.inicio))+'</small></th>').join('');
  const rows=members.map(p=>{
   const values=records.map(r=>{const x=cells.get(String(r.event.id)).get(p.id);return x?'<td title="'+esc(x.estado==='sin_fichaje'?'Sin fichaje: pendiente de revisión':B.asistencia({estado:x.estado}))+'">'+x.valor+'</td>':'<td title="No convocado">—</td>';}).join('');
   const active=records.reduce((n,r)=>n+Number(cells.get(String(r.event.id)).has(p.id)),0),present=records.reduce((n,r)=>n+Number(cells.get(String(r.event.id)).get(p.id)?.valor===1),0);
   return '<tr><th>'+esc(p.instrumento)+'</th><th>'+esc(p.nombre)+'</th>'+values+'<td><strong>'+present+'/'+active+'</strong></td><td>'+fmt(pct(present,active))+'</td></tr>';
  }).join('');
  const target=$('jc-att-matrix');
  target.innerHTML=records.length?'<div class="row"><button id="jc-att-excel" type="button">Exportar Excel (.xlsx)</button><button id="jc-att-pdf" type="button">Exportar PDF</button></div><p class="muted">Los encabezados muestran el nombre y fecha de cada evento. 1 = presencia registrada; 0 = sin presencia registrada; — = no convocado. Un 0 sin fichaje no equivale a ausencia confirmada.</p><div class="table-scroll" style="max-height:65vh"><table class="bp-report-table"><thead><tr><th>Instrumento</th><th>Músico</th>'+headers+'<th>Presentes / convocados</th><th>%</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="muted">No hay eventos para crear la matriz.</p>';
  const data=()=>[ ['Instrumento','Músico',...records.map(r=>day(r.event.inicio)+' · '+r.event.titulo),'Presencias','Convocatorias','Porcentaje (%)'], ...members.map(p=>{let present=0,active=0;const values=records.map(r=>{const x=cells.get(String(r.event.id)).get(p.id);if(!x)return '';active++;present+=x.valor;return x.valor;});return [p.instrumento,p.nombre,...values,present,active,pct(present,active)??''];}) ];
  const file='jc-matriz-asistencia-'+range.desde+'-'+range.hasta;
  const excel=$('jc-att-excel');if(excel)excel.onclick=async()=>{
   excel.disabled=true;try{await loadExcel();}catch(e){B.notice(e.message,true);return;}finally{excel.disabled=false;}
   if(!excel.isConnected)return;
   const book=XLSX.utils.book_new(), sheet=XLSX.utils.aoa_to_sheet(data());
   sheet['!cols']=[{wch:23},{wch:32},...records.map(()=>({wch:32})),{wch:12},{wch:16},{wch:17}];
   sheet['!freeze']={xSplit:2,ySplit:1};
   XLSX.utils.book_append_sheet(book,sheet,'Asistencia');
   const list=XLSX.utils.aoa_to_sheet([['Fecha','Evento','Tipo','Convocados','Presentes','Pendientes sin fichaje','Confirmaron asistencia'],...records.map(r=>[day(r.event.inicio),r.event.titulo,kindLabel(r.event.tipo),r.total,r.yes,r.miss,r.forecast])]);
   list['!cols']=[{wch:15},{wch:45},{wch:20},{wch:15},{wch:15},{wch:24},{wch:24}];
   XLSX.utils.book_append_sheet(book,list,'Eventos');
   XLSX.writeFile(book,file+'.xlsx');
  };
  const pdf=$('jc-att-pdf');if(pdf)pdf.onclick=()=>{
   const JsPDF=window.jspdf?.jsPDF;
   if(!JsPDF){B.notice('No se ha cargado el módulo PDF. Recarga la página.',true);return;}
   const doc=new JsPDF({orientation:'landscape',unit:'mm',format:'a4'});
   if(typeof doc.autoTable!=='function'){B.notice('No se ha cargado el generador de tablas PDF.',true);return;}
   const all=data(), base=all.slice(1), width=8;
   for(let offset=0;offset<records.length;offset+=width){
    if(offset)doc.addPage();
    const part=records.slice(offset,offset+width),head=['Instrumento','Músico',...part.map(r=>day(r.event.inicio)+'\n'+r.event.titulo),'Pres.','Conv.','%'];
    const body=base.map(r=>[r[0],r[1],...r.slice(2+offset,2+offset+part.length),...r.slice(-3)]);
    doc.setFontSize(12);doc.text('Julián Cerdán · Matriz de asistencia',12,12);
    doc.setFontSize(8);doc.text(range.desde+' a '+range.hasta+' · Eventos '+(offset+1)+'–'+(offset+part.length)+' de '+records.length,12,18);
    doc.autoTable({head:[head],body,startY:23,margin:{left:9,right:9},styles:{fontSize:6,cellPadding:1.6,overflow:'linebreak'},headStyles:{fontSize:6},columnStyles:{0:{cellWidth:24},1:{cellWidth:34}},theme:'grid'});
   }
   doc.save(file+'.pdf');
  };
 }
 function bar(label,numerator,denominator,subtitle=''){
  const value=pct(numerator,denominator);
  return '<div class="jc-att-bar-row"><div class="jc-att-bar-head"><strong>'+esc(label)+'</strong><span>'+fmt(value)+'</span></div><div class="jc-att-progress" role="progressbar" aria-label="'+esc(label)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+(value??0)+'"><span style="width:'+(value??0)+'%"></span></div><small>'+esc(subtitle||numerator+' presencias de '+denominator+' convocatorias')+'</small></div>';
 }
 const avg=items=>{
  const valid=items.filter(r=>r.total>0);
  return valid.length?Math.round(valid.reduce((sum,r)=>sum+100*r.yes/r.total,0)*10/valid.length)/10:null;
 };
 let statView='summary',memberQuery='',memberSort='name',memberSelected='',instrumentSelected='';
 function totals(records){
  return records.reduce((a,r)=>({total:a.total+r.total,yes:a.yes+r.yes,miss:a.miss+r.miss}),{total:0,yes:0,miss:0});
 }
 function groupRows(records,fn){
  const groups=new Map();
  for(const record of records)for(const p of record.rows){
   const key=fn(p),g=groups.get(key)||{key,nombre:p.nombre,instrumentos:new Set(),ids:new Set(),total:0,yes:0,miss:0,items:[]};
   g.total++;g.yes+=p.valor===1?1:0;g.miss+=p.estado==='sin_fichaje'?1:0;g.instrumentos.add(p.instrumento||'Sin instrumento');g.ids.add(p.id);g.items.push({p,event:record.event});groups.set(key,g);
  }
  return [...groups.values()];
 }
 function seasonRows(records,range){
  const out=[];
  for(let y=+range.desde.slice(0,4);y<=+range.hasta.slice(0,4);y++){
   const from=[range.desde,y+'-01-01'].sort().at(-1),to=[range.hasta,y+'-12-31'].sort()[0];
   const list=records.filter(r=>day(r.event.inicio).startsWith(String(y)));
   out.push({year:y,from,to,list,...totals(list)});
  }
  return out;
 }
 const noData=msg=>'<p class="jc-empty">'+esc(msg)+'</p>';
 function kpi(label,value,detail=''){
  return '<div class="jc-att-kpi"><span class="jc-att-kpi-title">'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
 }
 function eventCard(r){
  return '<article class="jc-att-event-card"><div class="jc-att-event-main"><div class="jc-att-event-title"><strong>'+esc(r.event.titulo)+'</strong><small>'+esc(B.fecha(r.event.inicio))+' · '+esc(kindLabel(r.event.tipo))+'</small></div><div class="jc-att-event-percent">'+fmt(r.coverage)+'</div></div><div class="jc-att-progress"><span style="width:'+(r.coverage??0)+'%"></span></div><div class="jc-att-event-foot"><span>'+r.yes+' / '+r.total+' presentes</span><button type="button" data-att-inspect="'+esc(r.event.id)+'">Ver detalle</button></div></article>';
 }
 function byActivity(records){
  return Object.keys(tipos).map(kind=>{
   const list=records.filter(r=>r.event.tipo===kind),t=totals(list);
   return list.length?bar(kindLabel(kind),t.yes,t.total,list.length+' eventos · '+t.yes+' de '+t.total+' convocatorias'):'';
  }).join('')||noData('No hay actividades en este intervalo.');
 }
 function dateLabel(s){
  const [y,m,d]=s.split('-');return d+'/'+m+'/'+y;
 }
 function summaryView(records){
  const t=totals(records),members=new Set(records.flatMap(r=>r.rows.map(p=>p.id)));
  return '<div class="jc-att-kpi-grid jc-att-mini">'+kpi('Tasa de presencia',fmt(pct(t.yes,t.total)),t.yes+' de '+t.total+' convocatorias')+kpi('Actividades',records.length,'finalizadas')+kpi('Media por evento',fmt(avg(records)),'cada evento tiene el mismo peso')+kpi('Sin fichaje',t.miss,'pendientes de revisión')+'</div>'+
   '<section class="jc-att-section"><div class="jc-att-section-title"><h3>Por actividad</h3><small>'+members.size+' músicos en el período</small></div>'+byActivity(records)+'</section>'+
   '<section class="jc-att-section"><div class="jc-att-section-title"><h3>Últimos eventos</h3><button type="button" data-att-history>Ver historial</button></div><div class="jc-att-event-grid">'+(records.slice(-6).reverse().map(eventCard).join('')||noData('No hay eventos.'))+'</div></section>';
 }
 function memberList(records){
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const people=groupRows(records,p=>p.id).filter(p=>norm(p.nombre+' '+[...p.instrumentos].join(' ')).includes(norm(memberQuery.trim())));
  people.sort((a,b)=>memberSort==='presence'?((pct(b.yes,b.total)??-1)-(pct(a.yes,a.total)??-1)||compare(a.nombre,b.nombre)):compare(a.nombre,b.nombre));
  const options=people.map(g=>'<option value="'+esc(g.key)+'"'+(memberSelected===g.key?' selected':'')+'>'+esc(g.nombre)+' · '+esc(g.instrumentos.size===1?[...g.instrumentos][0]:'Varios instrumentos')+'</option>').join('');
  return {people,options};
 }
 function memberView(records){
  return '<section class="jc-att-section"><h3>Asistencia individual</h3><div class="jc-scope-line"><label>Buscar<input type="search" id="jc-att-person-query" placeholder="Nombre o instrumento" value="'+esc(memberQuery)+'"></label><label>Orden<select id="jc-att-person-sort"><option value="name"'+(memberSort==='name'?' selected':'')+'>Nombre</option><option value="presence"'+(memberSort==='presence'?' selected':'')+'>Asistencia</option></select></label></div><label class="jc-att-select-label">Selecciona un músico<select id="jc-att-person"></select></label><div id="jc-att-person-detail"></div><div id="jc-att-person-list"></div></section>';
 }
 function paintMember(records){
  const {people,options}=memberList(records),select=$('jc-att-person');
  if(!people.some(p=>p.key===memberSelected))memberSelected='';
  select.innerHTML='<option value="">Selecciona un músico…</option>'+options;select.value=memberSelected;
  const g=people.find(p=>p.key===memberSelected);
  $('jc-att-person-detail').innerHTML=g?'<div class="jc-att-person-card"><h3>'+esc(g.nombre)+'</h3><p class="muted">'+esc([...g.instrumentos].join(' · '))+'</p>'+bar('Tasa de presencia',g.yes,g.total,g.yes+' presentes de '+g.total+' convocatorias')+
   byActivity(g.items.map(({p,event})=>({event,total:1,yes:p.valor,miss:p.estado==='sin_fichaje'?1:0})))+
   '<details><summary>Ver actividad individual</summary>'+g.items.slice().reverse().map(({p,event})=>'<div class="jc-att-activity-row"><span><strong>'+esc(event.titulo)+'</strong><small>'+esc(B.fecha(event.inicio))+' · '+esc(p.instrumento)+'</small></span><b>'+esc(p.estado==='sin_fichaje'?'Sin fichaje':B.asistencia({estado:p.estado}))+'</b></div>').join('')+'</details></div>':noData('Selecciona un músico para ver sus indicadores.');
  $('jc-att-person-list').innerHTML='<small class="jc-list-count">'+people.length+' músicos</small>'+people.slice(0,8).map(p=>'<button class="jc-att-person-row" type="button" data-att-person="'+esc(p.key)+'" aria-pressed="'+(p.key===memberSelected)+'"><span><strong>'+esc(p.nombre)+'</strong><small>'+esc(p.instrumentos.size===1?[...p.instrumentos][0]:'Varios · ver actividad')+' · '+p.yes+'/'+p.total+'</small></span><b>'+fmt(pct(p.yes,p.total))+'</b></button>').join('')+(people.length>8?'<details class="jc-att-more-people"><summary>Ver otros '+(people.length-8)+' músicos</summary>'+people.slice(8).map(p=>'<button class="jc-att-person-row" type="button" data-att-person="'+esc(p.key)+'" aria-pressed="'+(p.key===memberSelected)+'"><span><strong>'+esc(p.nombre)+'</strong><small>'+esc(p.instrumentos.size===1?[...p.instrumentos][0]:'Varios · ver actividad')+' · '+p.yes+'/'+p.total+'</small></span><b>'+fmt(pct(p.yes,p.total))+'</b></button>').join('')+'</details>':'');
 }
 function instrumentView(records){
  const groups=groupRows(records,p=>(p.instrumento||'Sin instrumento').trim()||'Sin instrumento').sort((a,b)=>compare(a.key,b.key));
  if(!groups.some(g=>g.key===instrumentSelected))instrumentSelected='';
  return '<section class="jc-att-section"><div class="jc-att-section-title"><h3>Cobertura por instrumento</h3><small>'+groups.length+' grupos</small></div><p class="jc-att-small-note">Pulsa un instrumento para consultar los músicos y sus presencias. Se respeta el instrumento guardado en cada asistencia.</p>'+
   (groups.map(g=>'<button type="button" class="jc-att-instrument-row" data-att-instrument="'+esc(g.key)+'" aria-pressed="'+(instrumentSelected===g.key)+'">'+bar(g.key,g.yes,g.total,g.ids.size+' músicos · '+g.yes+'/'+g.total+' presencias')+'</button>').join('')||noData('No hay músicos convocados.'))+'<div id="jc-att-instrument-detail"></div></section>';
 }
 function paintInstrument(records){
  const g=groupRows(records,p=>(p.instrumento||'Sin instrumento').trim()||'Sin instrumento').find(g=>g.key===instrumentSelected);
  const target=$('jc-att-instrument-detail');if(!g||!target)return;
  const groups=new Map();
  for(const {p} of g.items){const x=groups.get(p.id)||{nombre:p.nombre,total:0,yes:0};x.total++;x.yes+=p.valor;groups.set(p.id,x);}
  target.innerHTML='<div class="jc-att-person-card"><h3>'+esc(g.key)+'</h3>'+[...groups.values()].sort((a,b)=>compare(a.nombre,b.nombre)).map(x=>bar(x.nombre,x.yes,x.total)).join('')+'</div>';
 }
 function seasonView(records,range){
  const years=seasonRows(records,range);
  return '<section class="jc-att-section"><h3>Comparativa por año natural</h3><p class="jc-att-small-note">Solo se cuentan eventos del intervalo elegido. Si un año es parcial, la comparación también lo es.</p><button class="jc-att-compare" type="button" id="jc-att-three">Consultar últimos 3 años</button>'+years.map(y=>'<div class="jc-att-year"><div class="jc-att-section-title"><h3>'+y.year+'</h3><small>'+dateLabel(y.from)+' – '+dateLabel(y.to)+'</small></div>'+bar('Tasa de presencia',y.yes,y.total,y.list.length+' eventos · '+y.yes+'/'+y.total+' convocatorias')+'<details><summary>Desglose por actividad</summary>'+byActivity(y.list)+'</details></div>').join('')+'</section>'+
  '<details class="jc-att-matrix-details"><summary><span><strong>Matriz y exportaciones</strong><small>Excel y PDF del período filtrado</small></span><span aria-hidden="true">▾</span></summary><div class="jc-att-matrix-body"><div id="jc-att-matrix"></div></div></details>';
 }
 function statistics(records,range){
  const views=[['summary','Resumen'],['members','Músicos'],['instruments','Instrumentos'],['seasons','Temporadas']];
  const target=$('jc-att-stats');
  target.innerHTML='<div class="jc-att-dashboard"><div class="jc-att-view-nav" role="group" aria-label="Tipo de análisis">'+views.map(([key,label])=>'<button type="button" data-stat-view="'+key+'" aria-pressed="'+(key===statView)+'">'+label+'</button>').join('')+'</div><div id="jc-att-content" class="jc-att-content"></div></div>';
  const content=$('jc-att-content');
  function paint(){
   target.querySelectorAll('[data-stat-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.statView===statView)));
   content.innerHTML=statView==='summary'?summaryView(records):statView==='members'?memberView(records):statView==='instruments'?instrumentView(records):seasonView(records,range);
   if(statView==='members'){
    $('jc-att-person-query').oninput=e=>{memberQuery=e.target.value;paintMember(records)};
    $('jc-att-person-sort').onchange=e=>{memberSort=e.target.value;paintMember(records)};
    $('jc-att-person').onchange=e=>{memberSelected=e.target.value;paintMember(records)};
    paintMember(records);
   }else if(statView==='instruments')paintInstrument(records);
   else if(statView==='seasons'){
    $('jc-att-three').onclick=()=>{$('jc-att-preset').value='compare';setPreset('compare',today());update();};
    const details=$('jc-att-matrix').closest('details');details.addEventListener('toggle',()=>{if(details.open&&!details.dataset.rendered){details.dataset.rendered='true';matrix(records,range);}});
   }
  }
  target.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.statView){statView=b.dataset.statView;paint();}
   else if(b.hasAttribute('data-att-history'))window.JCBandaNavigate?.open('historial');
   else if(b.dataset.attPerson){memberSelected=b.dataset.attPerson;paintMember(records);$('jc-att-person-detail').scrollIntoView({block:'nearest'});}
   else if(b.dataset.attInstrument){instrumentSelected=b.dataset.attInstrument;target.querySelectorAll('[data-att-instrument]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.attInstrument===instrumentSelected)));paintInstrument(records);$('jc-att-instrument-detail').scrollIntoView({block:'nearest'});}
  };
  paint();
 }
 async function update(force=false){
  if(busy){queued=true;forceNext=forceNext||force;return;}
  const {desde,hasta,tipo}=scope();if(!desde||!hasta||desde>hasta){B.notice('Selecciona un intervalo de fechas válido.',true);return;}
  busy=true;$('jc-att-applied').textContent='Consultando…';$('jc-att-history').textContent='Cargando…';$('jc-att-stats').textContent='Cargando…';
  try{
   const loaded=await snapshot(desde,hasta,{force});
   if(scope().desde!==desde||scope().hasta!==hasta||scope().tipo!==tipo){queued=true;return;}
   const rows=filter(loaded,tipo);history(rows);statistics(rows,{desde,hasta,tipo});$('jc-att-applied').textContent=dateLabel(desde)+' – '+dateLabel(hasta)+' · '+rows.length+' eventos';
   if(pendingInspect){const detail=document.getElementById('jc-history-'+pendingInspect);pendingInspect=null;if(detail){detail.open=true;detail.scrollIntoView({behavior:'smooth',block:'start'});}}
  }catch(e){$('jc-att-applied').textContent='Error en la consulta';$('jc-att-history').textContent='No se ha podido cargar el historial: '+e.message;$('jc-att-stats').textContent='No se han podido cargar las estadísticas: '+e.message;}
  finally{busy=false;if(queued){const next=forceNext;queued=false;forceNext=false;update(next);}}
 }
 function init(){
  const base=document.querySelector('[data-admin-view="banda"]');if(!base)return;
  const hist=base.querySelector('[data-operation-panel="historial"]'),stats=base.querySelector('[data-operation-panel="estadisticas"]');
  if(!hist||!stats)return;
  hist.insertAdjacentHTML('beforeend','<p>Los registros anteriores a la actualización del 22/12/2026 y las altas tardías usan el instrumento de la ficha como referencia. En las convocatorias PIN se conserva el instrumento guardado; para cuentas sin fichaje se muestra la ficha actual.</p><div id="jc-att-history"></div>');
  stats.insertAdjacentHTML('beforeend','<div id="jc-att-stats"></div>');
  stats.querySelector('.jc-operation-heading')?.insertAdjacentHTML('afterend',controls());
  const form=$('jc-att-query');setPreset('year',today());
  form.onsubmit=e=>{e.preventDefault();$('jc-att-date-box').open=false;updateRange();update(true);};
  $('jc-att-preset').onchange=e=>{if(setPreset(e.target.value,today()))update();};
  for(const id of ['jc-att-from','jc-att-to'])$(id).onchange=()=>{
   $('jc-att-preset').value='custom';updateRange();
  };
  $('jc-att-reload').onclick=()=>update(true);
  $('jc-att-kind').onchange=()=>update();
  stats.addEventListener('click',e=>{const inspect=e.target.closest('[data-att-inspect]');if(inspect){pendingInspect=inspect.dataset.attInspect;window.JCBandaNavigate?.open('historial');return;}const btn=e.target.closest('[data-att-open]');if(btn){window.JCBandaNavigate?.open('control');document.dispatchEvent(new CustomEvent('banda:select',{detail:btn.dataset.attOpen}));}});
  hist.addEventListener('click',e=>{const button=e.target.closest('[data-att-open]');if(button){window.JCBandaNavigate?.open('control');document.dispatchEvent(new CustomEvent('banda:select',{detail:button.dataset.attOpen}));}});
  const nav=base.querySelector('.jc-operations-tabs');
  document.addEventListener('jc:operation',e=>{if(['historial','estadisticas'].includes(e.detail)&&base.classList.contains('activa'))update();});
  document.addEventListener('jc:attendance-changed',()=>{if(base.classList.contains('activa')&&['historial','estadisticas'].some(id=>!base.querySelector('[data-operation-panel="'+id+'"]').hidden))update(true);});
  // Los filtros se comparten entre las dos vistas; la pantalla de historial dispone de acceso rápido a ellos.
  const shared=form;document.addEventListener('jc:operation',e=>{if(e.detail==='historial')hist.insertBefore(shared,$('jc-att-history'));else if(e.detail==='estadisticas')stats.insertBefore(shared,$('jc-att-stats'));});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();