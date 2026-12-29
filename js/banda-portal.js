/* Funciones privadas compartidas del portal. Ningún dato musical se guarda en el dispositivo. */
window.JCPortal=(()=>{
 const B=JCBanda,E=B.escape,$=id=>document.getElementById(id),time=v=>new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit'}).format(new Date(v));
 const rpc=async(action,data={})=>{const r=await clienteSupabase.rpc('banda_portal_accion',{p_accion:action,p_datos:data});if(r.error)throw Error(r.error.message);return r.data;};
 const run=async fn=>{try{await fn();}catch(e){B.notice(e.message,true);}};
 const normal=v=>String(v).trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
 function info(ev){const d=ev.extra||{};return `<div class="bp-practical"><p><b>Convocatoria de músicos:</b> ${B.fecha(d.convocatoria||ev.inicio)}</p>${ev.tipo==='actuacion'?`<p class="muted">Inicio de la actuación: ${B.fecha(ev.inicio)} · Fin previsto: ${B.fecha(ev.fin)}</p>`:''}${[['encuentro','Punto de encuentro'],['uniformidad','Uniformidad'],['transporte','Transporte'],['partituras','Partituras y material'],['contacto','Contacto']].filter(([k])=>d[k]).map(([k,label])=>`<p><b>${label}:</b> <span>${E(d[k])}</span></p>`).join('')}</div>`;}
 function reason(ev,response,auth){const j=ev.justificacion;return `${j?`<div class="bp-reason"><b>Justificación: ${E({pendiente:'pendiente de revisión',aceptada:'aceptada',rechazada:'rechazada'}[j.estado]||j.estado)}</b><p>${E(j.motivo)}</p>${j.revision?`<p>Respuesta de administración: ${E(j.revision)}</p>`:''}</div>`:''}${auth.musico&&response?.respuesta==='no_voy'&&ev.estado!=='cancelado'&&Date.parse(ev.fin)>Date.now()?`<button type="button" data-justify="${ev.id}">${j?'Editar justificación':'Justificar ausencia'}</button>`:''}`;}
 function reportHTML(rows,personal=false){if(!Array.isArray(rows)||!rows.length)return '<p class="muted">No hay convocatorias finalizadas en este período.</p>';if(personal)return rows.map(r=>`<article class="bp-stat-report"><h4>${r.tipo==='ensayo'?'Ensayos':r.tipo==='extraordinario'?'Extraordinarios':'Actuaciones'}</h4><p><strong>${r.total?Math.round(r.presentes/r.total*100):0}%</strong> · ${r.presentes} presencias de ${r.total} citas finalizadas</p><dl>${[['Ausencias confirmadas',r.ausentes],['Justificadas',r.justificadas],['Incidencias',r.incidencias],['Sin fichaje',r.sin_fichaje]].map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('')}</dl></article>`).join('');const total=rows.reduce((n,r)=>n+Number(r.total||0),0),pres=rows.reduce((n,r)=>n+Number(r.presentes||0),0),missing=rows.reduce((n,r)=>n+Number(r.sin_fichaje||0),0);return `<div class="jc-admin-quick-stats"><div class="jc-admin-stat"><strong>${rows.length}</strong><span>Registros de músicos</span></div><div class="jc-admin-stat"><strong>${total?Math.round(pres/total*100):0}%</strong><span>Presencias registradas</span></div><div class="jc-admin-stat"><strong>${missing}</strong><span>Sin fichaje · Revisar</span></div></div><details class="jc-detail-people"><summary>Ver listado nominal (${rows.length})</summary><div class="table-scroll"><table class="bp-report-table"><thead><tr><th>Músico / instrumento</th><th>Tipo</th><th>Presencias / citas</th><th>% registrado</th><th>Ausencias</th><th>Justificadas</th><th>Incidencias</th><th>Sin fichaje</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r.nombre)}<br><small>${E(r.instrumento)}</small></td><td>${r.tipo==='ensayo'?'Ensayos':r.tipo==='extraordinario'?'Extraordinarios':'Actuaciones'}</td><td>${r.presentes} / ${r.total}</td><td>${r.total?Math.round(r.presentes/r.total*100):0}%</td><td>${r.ausentes}</td><td>${r.justificadas}</td><td>${r.incidencias}</td><td>${r.sin_fichaje}</td></tr>`).join('')}</tbody></table></div></details>`;}
 let auth=null,memberEvents=[],memberReady=false,noticeBusy=false,currentEvent=null,reports=[],todayBusy=false,adminReady=false;
 async function personalReport(){const f=$('bp-personal-report'),rows=await rpc('informe',{...Object.fromEntries(new FormData(f)),usuario_id:auth.user.id});$('bp-personal-summary').innerHTML=reportHTML(rows,true);}
 async function push(action){
  const status=$('bp-push-status');if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))throw Error('Este navegador no permite avisos push. Puedes consultar las actuaciones en el portal.');
  const permissionRequest=action==='enable'?Notification.requestPermission():null;
  const session=(await clienteSupabase.auth.getSession()).data.session;if(!session)throw Error('Inicia sesión de nuevo.');
  const headers={'Content-Type':'application/json',Authorization:'Bearer '+session.access_token};
  if(permissionRequest&&await permissionRequest!=='granted')throw Error('No se ha concedido permiso. Puedes consultar las actuaciones en el portal.');
  const sw=await navigator.serviceWorker.register('/banda-sw.js',{scope:'/banda-avisos/'});
  if(!sw.active)await new Promise((resolve,reject)=>{const worker=sw.installing||sw.waiting;if(!worker)return reject(Error('No se ha podido preparar el servicio de avisos.'));const timer=setTimeout(()=>reject(Error('El servicio de avisos está tardando. Vuelve a intentarlo.')),12000);const check=()=>{if(worker.state==='activated'){clearTimeout(timer);resolve();}else if(worker.state==='redundant'){clearTimeout(timer);reject(Error('No se ha podido activar el servicio de avisos.'));}};worker.addEventListener('statechange',check);check();});
  let subscription=await sw.pushManager.getSubscription();
  if(action==='enable'){
   const permission=await permissionRequest;if(permission!=='granted')throw Error('No se ha concedido permiso. Puedes consultar las actuaciones en el portal.');
   if(!subscription){const r=await fetch('/.netlify/functions/banda-push',{headers});const data=await r.json();if(!r.ok)throw Error(data.error);const raw=atob(data.publicKey.replace(/-/g,'+').replace(/_/g,'/'));subscription=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});}
   const r=await fetch('/.netlify/functions/banda-push',{method:'POST',headers,body:JSON.stringify({subscription:subscription.toJSON()})});if(!r.ok)throw Error((await r.json()).error||'No se han podido activar los avisos.');status.textContent='Avisos del portal activados en este dispositivo. Se entregan cada pocos minutos.';
  }else{if(subscription){const r=await fetch('/.netlify/functions/banda-push',{method:'DELETE',headers,body:JSON.stringify({endpoint:subscription.endpoint})});if(!r.ok)throw Error('No se han podido desactivar los avisos.');await subscription.unsubscribe?.();}status.textContent='Avisos del portal desactivados en este dispositivo. Los avisos del directo público no se modifican.';}
 }
 document.addEventListener('portal:ready',e=>{
  auth=e.detail.auth;memberEvents=e.detail.events;
  if(!memberReady){memberReady=true;const f=$('bp-personal-report'),today=B.dia(new Date());f.elements.desde.value=today.slice(0,4)+'-01-01';f.elements.hasta.value=today;f.onsubmit=e=>{e.preventDefault();run(personalReport);};$('bp-personal-season').onclick=()=>{f.elements.desde.value=String(+today.slice(0,4)-(Number(today.slice(5,7))<9?1:0))+'-09-01';f.elements.hasta.value=today;f.requestSubmit();};

   for(const [id,action] of [['bp-push-enable','enable'],['bp-push-disable','disable']])$(id).onclick=e=>run(async()=>{e.currentTarget.disabled=true;try{await push(action);}catch(err){$('bp-push-status').textContent=err.message;throw err;}finally{$(id).disabled=false;}});
   document.addEventListener('click',e=>{const b=e.target.closest('[data-justify]');if(!b)return;const ev=memberEvents.find(x=>x.id===b.dataset.justify);if(!ev)return;const f=$('bp-justify-form');f.elements.evento_id.value=ev.id;f.elements.motivo.value=ev.justificacion?.motivo||'';$('bp-justify-error').hidden=true;$('bp-justify-dialog').showModal();});
   $('bp-justify-close').onclick=()=>$('bp-justify-dialog').close();$('bp-justify-form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await rpc('justificar',Object.fromEntries(new FormData(e.target)));$('bp-justify-dialog').close();$('banda-refresh').click();B.notice('Justificación enviada a administración.');}catch(err){$('bp-justify-error').textContent=err.message;$('bp-justify-error').hidden=false;}finally{b.disabled=false;}};
  }
  run(personalReport);
 });
 function openEditor(){if(!currentEvent)return;const f=$('bp-detail-form'),ev=currentEvent,d=ev.extra||{};f.reset();f.elements.evento_id.value=ev.id;f.elements.convocatoria.value=B.localInput(d.convocatoria||ev.inicio);for(const k of ['uniformidad','transporte','encuentro','partituras','contacto'])f.elements[k].value=d[k]||'';f.elements.objetivos.value=Object.entries(d.objetivos||{}).map(([k,v])=>`${k}: ${v}`).join('\n');$('bp-public-time').textContent='Inicio público: '+B.fecha(ev.inicio)+' · Fin: '+B.fecha(ev.fin);$('bp-editor').hidden=false;$('bp-editor').scrollIntoView({behavior:'smooth'});}
 async function adminDetail(ev){
  currentEvent=ev;const host=$('bp-event-extra');if(!host)return;
  const reasons=await B.query('banda_justificaciones',q=>q.eq('evento_id',ev.id));if(currentEvent.id!==ev.id||!host.isConnected)return;
  host.innerHTML=`<h3>Información para la banda</h3>${info(ev)}<div class="row"><button type="button" id="bp-edit-info">Editar ficha práctica y objetivos</button>${ev.tipo!=='ensayo'?'<button type="button" id="bp-remind">Recordar a quienes no han respondido</button>':''}</div><details class="jc-justification-details" ${reasons.some(j=>j.estado==='pendiente')?'open':''}><summary>Justificaciones (${reasons.length}) · ${reasons.filter(j=>j.estado==='pendiente').length} pendientes</summary><div id="bp-reviews">${reasons.map(j=>`<article class="event"><h4>${E(ev.memberNames?.[j.usuario_id]||'Músico convocado')}</h4><span class="badge">${E(j.estado)}</span><p class="bp-private-text">${E(j.motivo)}</p>${j.revision?`<p>${E(j.revision)}</p>`:''}<label>Respuesta privada<input data-review-note="${j.usuario_id}" maxlength="1000" value="${E(j.revision||'')}"></label><div class="row"><button type="button" data-review="aceptada" data-user="${j.usuario_id}">Aceptar</button><button type="button" data-review="rechazada" data-user="${j.usuario_id}">Rechazar</button></div></article>`).join('')||'<p class="muted">Sin justificantes de ausencia.</p>'}</div></details>`;
  $('bp-edit-info').onclick=openEditor;if($('bp-remind'))$('bp-remind').onclick=e=>run(async()=>{e.currentTarget.disabled=true;try{const r=await rpc('recordar',{evento_id:ev.id});B.notice(`${r.avisos} recordatorios guardados. Los repetidos en tres horas se omiten.`);}finally{if($('bp-remind'))$('bp-remind').disabled=false;}});
  $('bp-reviews').onclick=e=>{const b=e.target.closest('[data-review]');if(!b)return;run(async()=>{b.disabled=true;try{const input=[...host.querySelectorAll('[data-review-note]')].find(x=>x.dataset.reviewNote===b.dataset.user);await rpc('revisar',{evento_id:ev.id,usuario_id:b.dataset.user,estado:b.dataset.review,revision:input.value});document.dispatchEvent(new CustomEvent('banda:select',{detail:ev.id}));document.dispatchEvent(new Event('jc:attendance-changed'));B.notice('Justificación revisada.');}finally{if(b.isConnected)b.disabled=false;}});};
 }
 async function todayView(){if(todayBusy)return;todayBusy=true;try{
  const [events,details]=await Promise.all([B.query('banda_eventos',q=>q.order('inicio')),B.query('banda_detalles')]),now=Date.now(),today=B.dia(new Date());
  const list=events.map(e=>({...e,extra:details.find(d=>d.evento_id===e.id)||{}})).filter(e=>e.estado!=='cancelado'&&(B.dia(e.extra.convocatoria||e.inicio)===today||(Date.parse(e.extra.convocatoria||e.inicio)<=now&&Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)>=now)));
  if(!list.length){$('bp-today').innerHTML='<p class="muted">No hay convocatorias para hoy.</p>';return;}
  const ids=list.map(e=>e.id),[roster,answers,arrivals]=await Promise.all([B.query('banda_convocados',q=>q.in('evento_id',ids)),B.query('banda_respuestas',q=>q.in('evento_id',ids)),B.query('banda_asistencias',q=>q.in('evento_id',ids))]);
  let manual=null,pinByEvent=new Map();try{const pin=async(action,datos={})=>{const {data,error}=await clienteSupabase.rpc('banda_pin_admin',{p_accion:action,p_datos:datos});if(error||!Array.isArray(data))throw Error(error?.message||'PIN no disponible');return data;};manual=(await pin('listar')).filter(m=>m.activo===true);if(manual.length)for(let i=0;i<ids.length;i+=6)await Promise.all(ids.slice(i,i+6).map(async id=>pinByEvent.set(id,await pin('asistencias',{evento_id:id}))));}catch(e){manual=null;console.warn('Resumen PIN:',e.message);}
  $('bp-today').innerHTML=list.map(e=>{const r=roster.filter(x=>x.evento_id===e.id),a=answers.filter(x=>x.evento_id===e.id),f=arrivals.filter(x=>x.evento_id===e.id),pin=pinByEvent.get(e.id)||[],active=manual?new Set(manual.map(m=>m.id)):null,registered=f.filter(x=>x.estado==='presente').length,pinPresent=pin.filter(x=>active?.has(x.musico_id)&&x.estado==='presente').length,missing=r.filter(x=>!f.some(y=>y.usuario_id===x.usuario_id)).length,pinMissing=manual?manual.filter(m=>!pin.some(y=>y.musico_id===m.id)).length:0;return `<article class="event"><h3>${E(e.titulo)}</h3><p>Convocatoria ${time(e.extra.convocatoria||e.inicio)} · ${E(e.extra.encuentro||e.lugar)}</p><p>${e.tipo==='actuacion'?`${a.filter(x=>x.respuesta==='voy').length} confirmados · ${r.length-a.length} sin responder · `:''}${manual===null?registered+' presentes con cuenta · '+missing+' sin fichaje con cuenta · PIN no disponible':(registered+pinPresent)+' presentes · '+(missing+pinMissing)+' sin fichaje'}</p><div class="row"><button type="button" data-today-select="${e.id}">Ver fichajes y músicos</button><button type="button" class="primary" data-today-qr="${e.id}" ${Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)<=now?'disabled':''}>${Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)<=now?'Fichaje finalizado':'Mostrar QR'}</button></div></article>`;}).join('');
 }finally{todayBusy=false;}}
 document.addEventListener('admin:ready',()=>{
  if(adminReady)return;adminReady=true;const today=B.dia(new Date()),f=$('bp-report-form');f.elements.desde.value=today.slice(0,4)+'-01-01';f.elements.hasta.value=today;
  $('bp-today-refresh').onclick=()=>run(todayView);$('bp-today').onclick=e=>{const b=e.target.closest('[data-today-select],[data-today-qr]');if(b)document.dispatchEvent(new CustomEvent(b.dataset.todayQr?'banda:qr-evento':'banda:select',{detail:b.dataset.todayQr||b.dataset.todaySelect}));};
  document.addEventListener('banda:detalle',e=>run(()=>adminDetail(e.detail)));document.addEventListener('agenda:refresh',()=>run(todayView));run(todayView);document.addEventListener('jc:operation',e=>{if(e.detail==='control')run(todayView);});setInterval(()=>{if(!document.hidden&&document.querySelector('[data-admin-view="banda"].activa')&&!document.querySelector('[data-operation-panel="control"]')?.hidden)run(todayView);},30000);
  $('bp-detail-close').onclick=()=>$('bp-editor').hidden=true;$('bp-detail-form').onsubmit=e=>{e.preventDefault();run(async()=>{const b=e.submitter;b.disabled=true;try{const data=Object.fromEntries(new FormData(e.target));data.convocatoria=B.madridISO(data.convocatoria);const goals={};for(const line of data.objetivos.split('\n').filter(x=>x.trim())){const m=line.match(/^(.+):\s*(\d+)\s*$/);if(!m||+m[2]>200)throw Error('Escribe los objetivos como «Clarinete: 6», de 0 a 200.');if(Object.keys(goals).some(k=>normal(k)===normal(m[1])))throw Error('No repitas el mismo instrumento en los objetivos.');goals[m[1].trim()]=+m[2];}data.objetivos=goals;await rpc('detalle',data);$('bp-editor').hidden=true;document.dispatchEvent(new CustomEvent('banda:select',{detail:data.evento_id}));document.dispatchEvent(new Event('agenda:refresh'));B.notice('Ficha práctica guardada. Los músicos recibirán un aviso del cambio.');}finally{b.disabled=false;}});};
  let records=[];
  const legend='1 = asistencia registrada. 0 = sin presencia registrada, incluidos los casos sin fichaje o sin convocatoria.';
  function matrix(rows,kind){
   const events=records.filter(r=>r.event.tipo===kind);
   const date=new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',dateStyle:'short'});
   const labels=events.map(({event},i)=>(i+1)+'. '+date.format(new Date(event.inicio))+' · '+event.titulo);
   const present=events.map(r=>new Set(r.rows.filter(p=>p.estado==='presente').map(p=>p.id)));
   const body=rows.map(p=>{
    const values=present.map(ids=>Number(ids.has(p.id)));
    return [p.nombre,p.instrumento,...values,values.reduce((a,b)=>a+b,0)];
   });
   return {head:['Músico','Instrumento',...labels,'Total'],body};
  }
  function showReport(kind,download){
   const rows=reports.filter(r=>r.tipo===kind);
   const grid=kind!=='ensayo'&&rows.length?matrix(rows,kind):null;
   const tr=(cells,tag)=>'<tr>'+cells.map((v,i)=>'<'+tag+' style="padding:8px;text-align:'+(i<2?'left':'center')+';min-width:'+(i<2?145:95)+'px;white-space:normal">'+E(String(v??''))+'</'+tag+'>').join('')+'</tr>';
   $('bp-report').innerHTML=grid?'<p>'+legend+'</p><div style="overflow:auto;max-height:65vh;max-width:100%;contain:inline-size"><table style="width:max-content"><thead style="position:sticky;top:0;background:#252525;color:white">'+tr(grid.head,'th')+'</thead><tbody>'+grid.body.map(row=>tr(row,'td')).join('')+'</tbody></table></div>':reportHTML(rows);
   if(download&&rows.length)download(rows,kind,grid);
  }
  function matrixPDF(JsPDF,grid,kind){
   const doc=new JsPDF({orientation:'landscape',unit:'mm',format:'a4'});
   const {desde,hasta}=f.elements;
   const title=kind==='actuacion'?'ACTUACIÓN':'EXTRAORDINARIO';
   const n=grid.head.length-3, count=grid.body.length;
   const blocks=Math.ceil(n/17), pages=Math.ceil(count/52);
   const left=7,x0=53,right=290,totalX=278,top=13;
   const font=(size,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);};
   function fit(text,width,size,bold=false){
    font(size,bold);
    const w=doc.getTextWidth(text);
    if(w>width)font(size*width/w,bold);
   }
   for(let b=0;b<blocks;b++){
    const start=Math.floor(n*b/blocks),end=Math.floor(n*(b+1)/blocks);
    const cw=Math.min(25,(totalX-x0)/(end-start)),tx=x0+cw*(end-start),last=tx+12;
    const headers=grid.head.slice(start+2,end+2).map(label=>{
     const m=label.match(/^\d+\. (.*?) · ([\s\S]*)$/);
     return m?[m[2].toLocaleUpperCase('es'),m[1]]:[label,''];
    });
    let height=27;
    font(6);
    for(const [name] of headers)while(height<53&&doc.splitTextToSize(name,height-3).length>Math.floor(cw/2.5)-1)height+=2;
    const y0=top+height;
    const capacity=Math.min(52,Math.floor((198-y0)/2.98));
    const pageCount=Math.max(pages,Math.ceil(count/capacity));
    for(let page=0;page<pageCount;page++){
     if(b||page)doc.addPage();
     const first=Math.floor(count*page/pageCount),stop=Math.floor(count*(page+1)/pageCount);
     const rh=Math.min(3.65,(198-y0)/(stop-first)),bottom=y0+rh*(stop-first);
     font(8,true);doc.text('JULIÁN CERDÁN   /   '+(kind==='actuacion'?'ACTUACIONES':'EVENTOS EXTRAORDINARIOS'),left,9);
     font(7);doc.text(desde.value+'   -   '+hasta.value+'     |     Eventos '+(start+1)+' a '+end+' de '+n,right,9,{align:'right'});
     font(7,true);doc.text(title,(left+x0)/2,top+height/2,{align:'center'});
     doc.text('TOTAL',tx+6,top+height/2,{align:'center'});
     headers.forEach(([name,date],j)=>{
      let size=6,lines;
      do{
       font(size);lines=doc.splitTextToSize(name,height-3);
       if((lines.length+1)*size*.41<=cw-.5)break;
       size-=.25;
      }while(size>2);
      const step=size*.41,xx=x0+cw*(j+.5)-lines.length*step/2+.65;
      [...lines,date].forEach((line,k)=>{
       fit(line,height-2,size,k===lines.length);
       doc.text(line,xx+k*step,y0-(height-doc.getTextWidth(line))/2,{angle:90});
      });
     });
     for(let i=first;i<stop;i++){
      const row=grid.body[i],y=y0+(i-first)*rh,base=y+rh/2+.75;
      if(i%2===0){doc.setFillColor(247,207,207);doc.rect(left,y,last-left,rh,'F');}
      const name=String(row[0]).toLocaleUpperCase('es');
      fit(name,x0-left-2,6.3);doc.text(name,left+.8,base);
      font(7);
      for(let j=start;j<end;j++)doc.text(String(row[j+2]),x0+(j-start+1)*cw-1,base,{align:'right'});
      font(7,true);doc.text(String(row.at(-1)),last-1,base,{align:'right'});
     }
     doc.setDrawColor(145);doc.setLineWidth(.09);
     for(let j=1;j<end-start;j++)doc.line(x0+j*cw,top,x0+j*cw,bottom);
     for(let i=1;i<stop-first;i++)doc.line(left,y0+i*rh,last,y0+i*rh);
     doc.setDrawColor(35);doc.setLineWidth(.22);doc.rect(left,top,last-left,bottom-top);
     for(const x of [x0,tx])doc.line(x,top,x,bottom);
     doc.line(left,y0,last,y0);
     font(6.5);doc.text(legend+' Total del período completo.',left,204);
     doc.text('Músicos '+(first+1)+' a '+stop+' de '+count+'   |   Pág. '+doc.getNumberOfPages(),right,204,{align:'right'});
    }
   }
   doc.save('jc-'+kind+'-'+desde.value+'-'+hasta.value+'.pdf');
  }
  let reportSeq=0;
  const period=()=>f.elements.desde.value+'|'+f.elements.hasta.value;
  function clearReport(){
   reportSeq++;reports=[];records=[];
   $('bp-report').textContent='Puedes consultar el informe o exportarlo directamente.';
  }
  for(const name of ['desde','hasta'])f.elements[name].addEventListener('change',clearReport);
  for(const name of ['agenda:refresh','jc:attendance-changed'])document.addEventListener(name,clearReport);
  $('bp-report-kind').onchange=()=>{
   if(!reports.length)return clearReport();
   showReport($('bp-report-kind').value);
  };
  function queryReport(download){
   if(!f.reportValidity())return;
   const seq=++reportSeq,selected=period(),kind=$('bp-report-kind').value;
   reports=[];records=[];
   $('bp-report').textContent='Cargando…';
   return run(async()=>{
    try{
     const data=await window.JCAttendanceData.snapshot(f.elements.desde.value,f.elements.hasta.value,{force:true});
     if(seq!==reportSeq)return;
     if(selected!==period()||kind!==$('bp-report-kind').value)return clearReport();
     reports=data.reports;
     records=data.records;
     showReport(kind,download);
    }catch(err){
     if(seq!==reportSeq)return;
     $('bp-report').textContent='No se ha podido generar el informe: '+err.message;
     throw err;
    }
   });
  }
  f.onsubmit=e=>{e.preventDefault();return queryReport();};
  const yearButton=document.createElement('button');
  yearButton.type='button';
  yearButton.id='bp-report-year';
  yearButton.textContent='Año completo';
  yearButton.title='Año natural de la fecha Desde';
  $('bp-report-month').after(yearButton);
  yearButton.onclick=()=>{
   const year=(f.elements.desde.value||B.dia(new Date())).slice(0,4);
   f.elements.desde.value=year+'-01-01';
   f.elements.hasta.value=year+'-12-31';
   f.requestSubmit();
  };
  $('bp-report-month').onclick=()=>{f.elements.desde.value=today.slice(0,7)+'-01';f.elements.hasta.value=today;f.requestSubmit();};$('bp-report-season').onclick=()=>{f.elements.desde.value=String(+today.slice(0,4)-(Number(today.slice(5,7))<9?1:0))+'-09-01';f.elements.hasta.value=today;f.requestSubmit();};
  $('bp-report-csv').onclick=()=>queryReport(exportCSV);
  $('bp-report-pdf').onclick=()=>queryReport(exportPDF);
  function exportCSV(selected,kind,grid){
   if(grid)return B.csv([grid.head,...grid.body],`asistencia-${kind}-banda.csv`);
   B.csv([['Músico','Instrumento','Tipo','Convocatorias finalizadas','Presentes','% presencias','Ausentes','Justificadas','Incidencias','Sin fichaje'],...selected.map(r=>[r.nombre,r.instrumento,r.tipo,r.total,r.presentes,r.total?Math.round(r.presentes/r.total*100):0,r.ausentes,r.justificadas,r.incidencias,r.sin_fichaje])],`asistencia-${kind}-banda.csv`);
  }
  function exportPDF(rows,kind,grid){
   const JsPDF=window.jspdf?.jsPDF;if(!JsPDF){B.notice('No se ha podido cargar la exportación PDF.',true);return;}
   if(grid)return matrixPDF(JsPDF,grid,kind);
   const doc=new JsPDF({unit:'mm',format:'a4'}),labels={ensayo:'Ensayos',actuacion:'Actuaciones',extraordinario:'Extraordinarios'},f=$('bp-report-form');
   const desde=f.elements.desde.value,hasta=f.elements.hasta.value;
   doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text('Julián Cerdán · Informe de asistencia',14,20);
   doc.setFont('helvetica','normal');doc.setFontSize(11);doc.text(labels[kind]+' · '+desde+' a '+hasta,14,29);
   const total=rows.reduce((n,r)=>n+Number(r.total||0),0),present=rows.reduce((n,r)=>n+Number(r.presentes||0),0);
   const noRecord=rows.reduce((n,r)=>n+Number(r.sin_fichaje||0),0),just=rows.reduce((n,r)=>n+Number(r.justificadas||0),0);
   doc.setFontSize(10);doc.text('Presencias registradas: '+present+' / '+total+' ('+(total?Math.round(present/total*100):0)+'%)',14,39);
   doc.text('Sin fichaje: '+noRecord+' · Justificadas: '+just,14,46);
   doc.setFontSize(8);doc.text('Sin fichaje no equivale a ausencia confirmada. Informe privado de administración.',14,53);
   const head=[['Músico','Instrumento','Presentes','Citas','%','Ausencias','Justif.','Sin fichaje']];
   const body=rows.map(r=>[r.nombre,r.instrumento,r.presentes,r.total,r.total?Math.round(r.presentes/r.total*100)+'%':'0%',r.ausentes,r.justificadas,r.sin_fichaje]);
   if(typeof doc.autoTable==='function'){doc.autoTable({head,body,startY:60,styles:{fontSize:8,cellPadding:2},headStyles:{fillColor:[36,42,49]},margin:{left:12,right:12}});}
   else{let y=61;doc.setFontSize(8);body.forEach(r=>{if(y>282){doc.addPage();y=18;}doc.text(r.map(String).join(' | ').slice(0,115),14,y);y+=6;});}
   doc.save('jc-'+kind+'-'+desde+'-'+hasta+'.pdf');
  }
  clearReport();
 });
 return {rpc,info,reason,normal};
})();
