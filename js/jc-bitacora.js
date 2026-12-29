function jcChicotas(rows){
 const groups=[];
 let open=null;
 for(const r of rows){
  const kind=r.tipo||r.kind;
  delete r.chicota;
  delete r.tramo;
  if(kind==='Recogida'){open=null;continue}
  if(kind==='Marcha'||kind==='Tambor'){
   if(!open){
    open={n:groups.length+1,start:r,m:0,t:0};
    groups.push(open);
   }
   if(kind==='Marcha')open.m++;else open.t++;
   r.chicota=open.n;
  }else if(kind==='Parada'&&open){
   open.end=r;
   r.chicota=open.n;
   open=null;
  }
 }
 const closed=groups.filter(g=>g.end);
 const sum=closed.reduce((v,g)=>v+g.m,0);
 const at=r=>r.started??Date.parse(r.instante);
 for(const g of groups){
  g.type=g.m?(g.t?'Mixta':'Musical'):'A tambor';
  if(!g.end)continue;
  g.ms=at(g.end)-at(g.start);
  const sec=Math.max(0,Math.floor(g.ms/1000));
  const duration=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
  g.end.tramo=g.type+' · '+g.m+' marcha'+(g.m===1?'':'s')+' · '+duration;
 }
 const lines=['Chicotás cerradas · '+closed.length+(open?' · 1 en curso':'')+(groups.length-closed.length-(open?1:0)?' · Hay tramos sin parada':'')];
 if(closed.length){
  const drum=closed.filter(g=>!g.m).length,mixed=closed.filter(g=>g.t&&g.m).length;
  lines.push('Musicales '+(closed.length-drum-mixed)+' · Mixtas '+mixed+' · A tambor '+drum+' ('+Math.round(100*drum/closed.length)+' %)');
  const sorted=closed.slice().sort((a,b)=>a.ms-b.ms);
  const fmt=ms=>Math.floor(ms/60000)+' min '+Math.floor(ms/1000%60)+' s';
  lines.push((sum/closed.length).toLocaleString('es-ES',{maximumFractionDigits:2})+(sum===closed.length?' marcha':' marchas')+' por chicotá · Media '+fmt(closed.reduce((a,g)=>a+g.ms,0)/closed.length));
  if(closed.length>1)lines.push('Más corta #'+sorted[0].n+' · '+fmt(sorted[0].ms)+' / Más larga #'+sorted.at(-1).n+' · '+fmt(sorted.at(-1).ms));
 }
 return lines;
}
// Registro interno. Ningún evento de este módulo se añade al listado público.
(()=>{
const $=id=>document.getElementById(id), db=clienteSupabase, fase=()=>$('inp-fase-marcha').value;
const active=()=>procesionActiva?.id_procesion, key=()=> 'jc:bitacora:'+usuarioActual.id;
const read=()=>JSON.parse(localStorage.getItem(key())||'[]');
const time=r=>Date.parse(r.instante), clock=r=>new Date(time(r)).toLocaleTimeString('es-ES',{hour12:false});
const span=ms=>ms<0?'Revisar horas':[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':');
const local=r=>{const d=new Date(time(r));return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,19)};
const button=(txt,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=txt;b.onclick=fn;return b};
const types=['Salida','Tambor','Parada','Fase','Nota','Recogida'];
const colors={Marcha:'#4cb699',Tambor:'#deb45b',Parada:'#a7afbd',Fase:'#7daff9'};
let rows=[],pid,serial=0,busy=false,failed='',phaseInit,ready=false;
const label=r=>r.tipo==='Marcha'?r.repertorio_transaccional?.catalogo_marchas?.titulo||'Marcha':r.tipo;
function status(){
 const q=read();
 $('jc-sync').textContent=(failed|| (q.length?'Pendientes en este dispositivo: '+q.length:'Sin registros privados pendientes'));
 $('jc-retry').hidden=!q.length;
}
async function sync(){
 if(busy||!ready)return;
 busy=true;failed='';
 try{
 for(const r of read()){
 if(!navigator.onLine)break;
 const {error}=await db.from('jc_bitacora').upsert(r,{onConflict:'id',ignoreDuplicates:true});
 if(error){
 if(error.code==='23505'&&['Salida','Recogida'].includes(r.tipo)){
 const {data}=await db.from('jc_bitacora').select('instante').eq('id_procesion',r.id_procesion).eq('tipo',r.tipo).eq('anulado',false).maybeSingle();
 if(!data)throw error;
 alert(r.tipo+' ya registrada. Comprueba la hora en el historial.');
 }else throw error;
 }
 localStorage.setItem(key(),JSON.stringify(read().filter(a=>a.id!==r.id)));
 }
 }catch(e){failed='Pendiente de sincronizar · '+e.message}
 finally{busy=false;status();if(pid)await refresh();if(!failed&&navigator.onLine&&read().length)setTimeout(sync,500)}
}
function mark(tipo){
 if(!active()||!ready)return;
 if(pid!==active()){pid=active();rows=[];$('jc-select').value=pid;}
 const instante=new Date().toISOString();
 const nota=tipo==='Nota'?prompt('Nota privada'):null;
 if(tipo==='Nota'&&!nota?.trim())return;
 if(tipo==='Recogida'&&!confirm('¿Marcar la recogida ahora? El directo seguirá abierto.'))return;
 const q=read(),r={id:crypto.randomUUID(),id_procesion:active(),tipo,fase:fase(),instante,nota:nota?.slice(0,500)||null};
 if(['Salida','Recogida'].includes(tipo)&&[...rows,...q].some(a=>a.id_procesion===active()&&a.tipo===tipo))return alert('Ya registrada. Corrige la hora en el historial.');
 try{localStorage.setItem(key(),JSON.stringify([...q,r]))}catch{alert('No se pudo guardar en este dispositivo.');return}
 if(['Salida','Tambor','Parada','Recogida'].includes(tipo))window.jcGPS?.capture(r.id);
 if(tipo==='Fase')phaseInit=active();
 $('jc-last').textContent=tipo+' · '+clock(r);
 status();sync();
}
async function refresh(){
 if(!pid||!ready)return;
 const token=++serial;
 try{
 const {data,error}=await db.from('jc_bitacora').select('*,repertorio_transaccional(fase,orden,catalogo_marchas(titulo),jc_hitos(etiqueta))').eq('id_procesion',pid).eq('anulado',false).order('instante');
 if(token!==serial)return;
 if(error)throw error;
 rows=data.map(r=>({...r,fase:r.repertorio_transaccional?.fase||r.fase}));
 $('jc-error').textContent='';
 if(pid===active()&&phaseInit!==pid){
 const last=rows.filter(r=>r.fase).at(-1);
 if(last&&[...$('inp-fase-marcha').options].some(o=>o.value===last.fase))$('inp-fase-marcha').value=last.fase;
 phaseInit=pid;
 }
 paint()
 }catch(e){$('jc-error').textContent='No se pudo actualizar el historial. '+e.message}
}
function paint(){
 const by=t=>rows.filter(r=>r.tipo===t),ms=by('Marcha'),s=by('Salida')[0],e=by('Recogida')[0];
 const gaps=ms.slice(1).map((r,i)=>time(r)-time(ms[i]));
 const dur=s&&e?time(e)-time(s):null;
 const stats=['Marchas '+ms.length,'Tambor '+by('Tambor').length,'Paradas '+by('Parada').length];
 if(dur!=null)stats.push('Duración '+span(dur));
 if(dur>0)stats.push((ms.length*3600000/dur).toFixed(1)+' marchas/h');
 if(gaps.length)stats.push('Entre inicios · media '+span((time(ms.at(-1))-time(ms[0]))/gaps.length)+' · máximo '+span(Math.max(...gaps)));
 const list=$('jc-list'),bar=$('jc-track');list.replaceChildren();bar.replaceChildren();
 const a=time(rows[0]||{}),range=time(rows.at(-1)||{})-a;
 stats.push(...jcChicotas(rows));
 const phases={};
 let current=null;
 for(const r of rows){
 delete r.duration;
 if(['Marcha','Tambor','Parada'].includes(r.tipo)){
 const p=phases[r.fase||'Sin fase']??={Marcha:0,Tambor:0,Parada:0};p[r.tipo]++;current=r
 }else if(r.tipo==='Fin'){
 if(current)current.duration=span(time(r)-time(current));
 current=null
 }else if(r.tipo==='Recogida')current=null
 }
 for(const [f,v] of Object.entries(phases))stats.push(f+' · '+v.Marcha+' marchas, '+v.Tambor+' a tambor, '+v.Parada+' paradas');
 $('jc-stats').textContent=rows.length?stats.join('\n'):'Sin registros horarios.';
 for(const r of rows){
 const text=local(r).slice(5,10)+' '+clock(r)+' · '+(r.chicota?'Chicotá '+r.chicota+' · ':'')+label(r)+(r.tramo?' · '+r.tramo:'')+' · '+(r.fase||'')+(r.duration?' · '+r.duration:'')+(r.calle?' · '+r.calle:r.gps_lat!=null?' · Sin calle':'')+(r.gps_m!=null?' · ±'+Math.ceil(r.gps_m)+' m'+(r.gps_m>30?' · Revisar':''):'')+(r.nota?' · '+r.nota:'');
 const b=button(text,()=>edit(r)),col=colors[r.tipo]||'#cbadff';
 b.style.borderLeft='5px solid '+col;list.prepend(b);
 const dot=button('',()=>edit(r));dot.title=text;dot.setAttribute('aria-label',text);
 dot.style.cssText='position:absolute;top:3px;padding:0;min-height:32px;width:7px;min-width:0;border:none;background:'+col+';left:'+(range?98*(time(r)-a)/range:0)+'%';bar.append(dot)
 }
 if(pid===active()&&!read().length)$('jc-last').textContent=rows.length?'Último · '+label(rows.at(-1))+' '+clock(rows.at(-1)):'Marca la salida real cuando comience.';
}
async function change(r,patch){
 const {error}=await db.from('jc_bitacora').update(patch).eq('id',r.id).select('id').single();
 if(error)return alert(error.message);
 $('jc-edit').close();await refresh()
}
function edit(r){
 const d=$('jc-edit');d.replaceChildren();
 const title=document.createElement('h3');title.textContent=label(r)+' · Hora local';
 const dt=document.createElement('input');dt.type='datetime-local';dt.step=1;dt.value=local(r);
 const note=document.createElement('textarea');note.placeholder='Nota privada';note.maxLength=500;note.value=r.nota||'';
 const road=document.createElement('input');
 road.placeholder='Calle y localidad';road.maxLength=240;road.value=r.calle||'';
 const caption=document.createElement('label');caption.textContent=r.tipo==='Marcha'?'Calle y localidad · visible en directo':'Calle y localidad · privado';caption.append(road);
 d.append(title,dt,note,caption,button('Guardar cambios',()=>{if(dt.value)change(r,{instante:dt.value===local(r)?r.instante:new Date(dt.value).toISOString(),nota:note.value,...(road.value!==(r.calle||"")?{calle:road.value.trim()}:{})})}));
 if(r.tipo!=='Marcha')d.append(button('Anular registro',()=>confirm('¿Anular este registro privado?')&&change(r,{anulado:true})));
 else{
 const sel=document.createElement('select');
 for(const v of ['','Salida','Presentación','Carrera oficial','Lugar destacado','Dedicatoria','Recogida'])sel.add(new Option(v||'Sin destacado público',v));
 const h=r.repertorio_transaccional?.jc_hitos;sel.value=(Array.isArray(h)?h[0]:h)?.etiqueta||'';
 d.append(document.createElement('hr'),sel,button('Actualizar destacado público',async()=>{
 if(!confirm('Se cambiará solo la etiqueta pública de esta marcha. ¿Continuar?'))return;
 const q=db.from('jc_hitos'),{error}=await(sel.value?q.upsert({id_registro:r.id_registro,etiqueta:sel.value}):q.delete().eq('id_registro',r.id_registro));
 if(error)return alert(error.message);d.close();refresh()
 }))
 }
 d.append(button('Cerrar',()=>d.close()));d.showModal()
}
function addPast(){
 if(!pid||!navigator.onLine)return alert('Selecciona una procesión con conexión.');
 const d=$('jc-edit');d.replaceChildren();
 const sel=document.createElement('select'),dt=document.createElement('input'),stage=document.createElement('select');
 for(const t of types)sel.add(new Option(t,t));
 for(const f of ['Sin fase','Ida','Carrera Oficial','Vuelta','Día','Noche'])stage.add(new Option(f,f));
 dt.type='datetime-local';dt.step=1;dt.value=local(rows.at(-1)||{instante:new Date().toISOString()});
 d.append('Añadir registro privado · Revisa fecha y hora',sel,dt,stage,button('Guardar registro',async()=>{
 if(!dt.value)return;
 const {error}=await db.from('jc_bitacora').insert({id_procesion:pid,instante:new Date(dt.value).toISOString(),tipo:sel.value,fase:stage.value,nota:'Añadido manualmente'});
 if(error)return alert(error.message);
 d.close();refresh()
 }),button('Cancelar',()=>d.close()));d.showModal()
}
function activate(){
 window.jcGPS?.stopIfUnavailable();
 if(!ready)return;
 $('jc-controls').hidden=!active();
 if(active()){pid=active();phaseInit=null;rows=[];refresh()}
}
window.jcRegistro={activate,refresh,blocked:()=>ready&&read().some(r=>r.id_procesion===active())};
document.addEventListener('admin:ready',()=>{
 if(perfilActual?.rol!=='admin')return;
 ready=true;
 for(const t of ['Tambor','Parada','Salida','Nota','Recogida']){
 const b=button(t,()=>mark(t));b.dataset.mark=t;$('jc-buttons').append(b)
 }
 $('inp-fase-marcha').addEventListener('change',()=>mark('Fase'));
 $('jc-retry').onclick=sync;
 $('jc-undo').onclick=async()=>{
 if(pid!==active())return alert('Selecciona el directo activo en el historial.');
 if(read().length)return alert('Sincroniza primero los registros pendientes.');
 await refresh();if($('jc-error').textContent)return;
 const r=rows.at(-1);if(!r)return;
 if(r.tipo==='Marcha')return alert('Corrige o elimina la marcha en la tabla del directo.');
 if(confirm('¿Anular '+r.tipo+' de las '+clock(r)+'?'))change(r,{anulado:true})
 };
 $('jc-archive').ontoggle=async function(){
 if(!this.open){if(active()&&pid!==active()){pid=active();rows=[];refresh()}return;}
 const {data,error}=await db.from('maestro_procesiones').select('id_procesion,fecha,hermandad').neq('tipo','Concierto').order('fecha',{ascending:false});
 if(error)return alert(error.message);
 const sel=$('jc-select');sel.replaceChildren(new Option('Selecciona una procesión',''));
 for(const r of data)sel.add(new Option(r.fecha+' · '+r.hermandad,r.id_procesion));
 sel.value=pid||'';sel.onchange=()=>{pid=Number(sel.value);rows=[];paint();refresh()};
 refresh()
 };
 $('jc-update').onclick=refresh;
 $('jc-update').after(button('Añadir registro privado',addPast));
 window.addEventListener('online',sync);
 setInterval(()=>{if(read().length&&navigator.onLine)sync()},30000);
 activate();status();sync()
},{once:true})
})();