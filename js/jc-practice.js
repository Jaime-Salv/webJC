// Simulación efímera. El documento aislado no recibe credenciales ni objetos de la aplicación.
(()=>{
'use strict';
function practiceModel(){
 const events=[];
 let offline=false,serial=0;
 const lastMarch=()=>events.slice().reverse().find(e=>e.kind==='Marcha'&&!e.pending);
 function record(kind,phase,text='',author=''){
  if(['Salida','Recogida'].includes(kind)&&events.some(e=>e.kind===kind))return false;
  events.push({id:++serial,kind,phase,text,author,pending:offline,started:Date.now(),time:new Date().toLocaleTimeString('es-ES',{hour12:false})});
  return true;
 }
 function toggle(){
  offline=!offline;
  if(!offline)events.forEach(e=>e.pending=false);
 }
 function undo(){
  if(offline||!events.length||events.at(-1).kind==='Marcha')return false;
  return !!events.pop();
 }
 function correct(id,text,phase,author){
  if(offline||lastMarch()?.id!==id)return false;
  Object.assign(lastMarch(),{text,phase,author});return true;
 }
 return {events,lastMarch,record,toggle,undo,correct,get offline(){return offline},reset(){events.length=0;offline=false;serial=0}};
}
function runPractice(catalog){
 const $=id=>document.getElementById(id);
 const model=practiceModel(),rows=model.events;
 const sample=!catalog.length;
 if(sample)catalog=[{n:'1',t:'Alba en el puerto'},{n:'2',t:'Azahar de abril'},{n:'3',t:'Regreso por la plaza'}];
 const author=$('author'),search=$('query'),phase=$('phase'),status=msg=>$('status').textContent=msg;
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 let editing=null,savedPhase='',selected=null;
 $('source').textContent=sample?'Ejemplos · prueba 1, 2 o 3. También puedes escribir un título.':'Repertorio en caché · '+catalog.length+' marchas. También puedes escribir un título.';
 const display=r=>r.text+(r.author?' · '+r.author:'');
 const match=()=>selected||catalog.find(x=>x.n===search.value.trim()||norm(x.t)===norm(search.value));
 function syncAuthor(){
  const item=match();
  if(item||author.readOnly||!search.value.trim())author.value=item?.a||'';
  author.readOnly=!!item;
  author.placeholder=item?'Autor del repertorio':'Autor o compositor (opcional)';
  $('authorField').hidden=!search.value.trim()||!!item&&!item.a;
 }
 function phases(){
  phase.replaceChildren();
  for(const name of $('type').value==='Gloria'?['Día','Noche']:['Ida','Carrera Oficial','Vuelta'])phase.add(new Option(name,name));
 }
 function paint(){
  const n=kind=>rows.filter(r=>r.kind===kind).length;
  const waiting=rows.filter(r=>r.pending).length;
  $('counts').textContent=n('Marcha')+' marchas · '+waiting+' pendientes';
  $('network').textContent=model.offline?'Recuperar conexión':'Simular corte';
  $('network').setAttribute('aria-pressed',String(model.offline));
  $('network').disabled=!!editing;
  const last=model.lastMarch();
  $('head').textContent=last?'Última confirmada · '+last.phase:'Última marcha confirmada';
  $('last').textContent=last?display(last):'Sin marchas confirmadas';
  $('latest').textContent=rows.length?' · '+rows.at(-1).kind+' · '+rows.at(-1).time:'';
  $('edit').disabled=!last||model.offline||!!editing;
  $('type').disabled=!!rows.length;
  $('cancel').hidden=!editing;
  $('label').textContent=editing?'Corregir última marcha':'Siguiente marcha';
  $('add').textContent=editing?'Actualizar':'Añadir';
  $('undo').disabled=model.offline||!rows.length||rows.at(-1).kind==='Marcha'||!!editing;
  document.querySelectorAll('[data-mark],#note,#saveNote').forEach(b=>b.disabled=!!editing);
  $('summary').textContent=n('Marcha')+' marchas · '+n('Tambor')+' a tambor · '+n('Parada')+' paradas';
  $('timeline').replaceChildren();
  let current=null;
  for(const r of rows){
   delete r.duration;
   if(r.kind==='Marcha'||r.kind==='Tambor')current=r;
   if(r.kind==='Parada'&&current){
    const sec=Math.max(0,Math.floor((r.started-current.started)/1000));
    current.duration=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
   }
   if(r.kind==='Parada'||r.kind==='Recogida')current=null;
  }
  for(const r of rows.slice().reverse()){
   const li=document.createElement('li'),time=document.createElement('time'),desc=document.createElement('span');
   time.textContent=r.time;desc.textContent=(r.kind==='Marcha'?display(r):r.kind+(r.text?' · '+r.text:''))+' · '+r.phase;
   li.append(time,desc);
   if(r.duration)desc.textContent+=" · "+r.duration;
   if(r.place)desc.textContent+=" · "+r.place;
   if(r.pending){const p=document.createElement('b');p.textContent='Pendiente';li.append(p)}
   $('timeline').append(li);
  }
 }
 function clearInput(){
  if(editing)phase.value=savedPhase;
  editing=null;selected=null;search.value='';syncAuthor();$('picks').replaceChildren();
 }
 let seq=0,enabled=false;
 function gps(on){
   enabled=on;
   $('gps').textContent=on?'Desactivar ubicación':'Registrar ubicación';
   $('gpsInfo').textContent=on?'Buscando posición…':'GPS apagado';
   parent.postMessage({jcPractice:on?'start':'stop'},'*');
 }
 $('gps').onclick=()=>gps(!enabled);
 window.addEventListener('message',e=>{
   if(e.source!==parent||e.data?.jcPractice!=='result'||!enabled)return;
   const {token,label,denied}=e.data;
   const row=rows.find(r=>r.token===token&&token);
   if(token&&!row)return;
   if(row){row.place=label;paint()}
   if(denied)gps(false);
   $('gpsInfo').textContent=label;
 });
 function record(kind,text='',author=''){
  const ok=model.record(kind,phase.value,text,author);
  if(ok&&enabled&&kind!=='Nota'){
   rows.at(-1).token=++seq;
   rows.at(-1).place='Buscando posición…';
   parent.postMessage({jcPractice:'capture',token:seq},'*');
  }
  status(ok?kind+(model.offline?' pendiente · corte simulado':' registrada en la simulación'):kind+' ya registrada.');
  paint();
 }
 search.oninput=()=>{
  selected=null;syncAuthor();
  const q=norm(search.value),p=$('picks');p.replaceChildren();if(!q)return;
  for(const item of catalog.filter(x=>/^\d+$/.test(q)?x.n.startsWith(q):norm(x.t).includes(q)).slice(0,6)){
   const b=document.createElement('button');b.textContent=item.n+' · '+item.t;
   b.onclick=()=>{selected=item;search.value=item.t;syncAuthor();p.replaceChildren();search.blur()};p.append(b);
  }
 };
 $('add').onclick=()=>{
  const val=search.value.trim();
  if(!val){status('Escribe un número o título.');search.focus();return}
  const item=match();
  if(!item&&/^\d+$/.test(val)){status('Número desconocido. Escribe el título.');return}
  const title=item?.t||val,composer=item?(item.a||''):author.value.trim();
  if(editing){
   if(!model.correct(editing,title,phase.value,composer)){status('No se pudo corregir.');return}
   status('Marcha corregida en la práctica.');
  }else record('Marcha',title,composer);
  clearInput();search.blur();paint();
 };
 search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('add').click()}};
 $('edit').onclick=()=>{const r=model.lastMarch();if(!r)return;clearInput();editing=r.id;savedPhase=phase.value;phase.value=r.phase;search.value=r.text;syncAuthor();if(!author.readOnly)author.value=r.author||'';paint();search.focus();search.select()};
 $('cancel').onclick=()=>{clearInput();paint();status('Corrección cancelada.')};
 phase.onchange=()=>{if(!editing)record('Fase')};
 $('type').onchange=phases;
 document.querySelectorAll('[data-mark]').forEach(b=>b.onclick=()=>record(b.dataset.mark));
 $('note').onclick=()=>{const box=$('notes');box.hidden=!box.hidden;if(!box.hidden)$('noteValue').focus()};
 $('saveNote').onclick=()=>{const txt=$('noteValue').value.trim();if(txt){record('Nota',txt);$('noteValue').value='';$('notes').hidden=true}};
 $('undo').onclick=()=>{if(model.undo()){phase.value=rows.at(-1)?.phase||phase.options[0].value;paint();status('Marca privada deshecha.')}};
 $('network').onclick=()=>{
  const n=rows.filter(r=>r.pending).length;model.toggle();paint();
  status(model.offline?'Sin cobertura simulada. Los registros quedan en cola.':'Simulación al día · '+n+' registros recuperados sin enviar datos.');
 };
 $('reset').onclick=()=>{$('confirm').hidden=false;$('keep').focus()};
 $('keep').onclick=()=>{$('confirm').hidden=true};
 $('clear').onclick=()=>{
  gps(false);model.reset();clearInput();phases();$('notes').hidden=true;$('noteValue').value='';$('confirm').hidden=true;
  status('Simulación reiniciada.');paint();window.scrollTo(0,0);
 };
 phases();paint();
}
const page="<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'\">\n<style>\n*{box-sizing:border-box}body{margin:0;background:#0e1219;color:#f8f6f1;font:15px/1.4 system-ui,sans-serif;color-scheme:dark}main{max-width:680px;margin:auto;padding:12px 12px calc(24px + env(safe-area-inset-bottom))}button,select,input{font:inherit;color:inherit;min-height:46px;background:#212a36;border:1px solid #414e60;border-radius:10px;padding:8px;min-width:0}button{cursor:pointer;touch-action:manipulation;font-weight:600;font-size:14px}button:active{background:#465366}button:disabled{opacity:.48;cursor:default}input,select{width:100%;font-size:16px;background:#0b1017}button:focus-visible,input:focus,select:focus{outline:2px solid #ecce87}small,summary,label,#source{color:#c1cad6;font-size:13px}strong,li,output{overflow-wrap:anywhere}summary{cursor:pointer;padding:12px 0;font-weight:600}p{margin:6px 0}section,details{margin:10px 0;padding:12px;background:#171e28;border:1px solid #303b48;border-radius:14px}details{padding-block:3px}details[open]{padding-bottom:12px}.row{display:flex;align-items:center;justify-content:space-between;gap:8px}.row>*{min-width:0}.row button{flex-shrink:0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:end;margin-top:8px}.grid button{font-size:15px}.gold{color:#1d170c;background:#e8c273;border-color:#e8c273}.big button{font-size:18px;min-height:58px}.blue{background:#32485f;border-color:#7192ae}.sub{grid-template-columns:repeat(3,minmax(0,1fr))}.sub button{font-size:13px;padding:4px;line-height:1.2;overflow-wrap:anywhere}#network[aria-pressed=true]{color:#ffe0ac;background:#533616}#status{display:block;color:#a6e2cb;font-size:13px;margin:6px 0;min-height:18px}#last{display:block;font-size:17px}#picks{display:grid;gap:4px;max-height:172px;overflow:auto}#picks button{text-align:left;font-weight:400}.wide{width:100%;margin-top:8px}#timeline{list-style:none;padding:0;margin:0}li{display:flex;gap:10px;align-items:baseline;border-top:1px solid #344050;padding:10px 0;font-size:14px}time{font-size:12px;color:#bdc8d6;font-variant-numeric:tabular-nums}li span{flex:1}li b{color:#f6cb80;font-size:11px}#counts{font-size:13px;color:#f1ce86}#reset{color:#ffc1b4}#phase{margin-top:3px}#query{margin-top:5px}#stats{padding-top:8px}#stats h3{margin:0 0 6px;font-size:16px}[hidden]{display:none!important}@media(max-width:365px){.sub button{font-size:12px}.row button{font-size:12px}.row{gap:5px}section{padding:9px}}\n</style></head>\n<body><main>\n<div class=\"row\"><span id=\"counts\"></span><button id=\"network\" aria-pressed=\"false\">Simular corte</button></div>\n<output id=\"status\" role=\"status\">Pulsa Salida para comenzar o añade una marcha.</output>\n<details><summary>Cómo practicar · tipo de procesión</summary>\n<label>Tipo<select id=\"type\"><option>Semana Santa</option><option>Gloria</option></select></label>\n<p>Marca Salida, añade dos marchas seguidas y pulsa Tambor. Simula un corte, registra una parada y recupera la conexión. Comprueba el historial y marca Recogida.</p>\n<small>La cola es ficticia. Nada se envía al recuperar la conexión. Al cerrar o recargar se borra todo.</small></details>\n<section>\n<div class=\"row\"><div><small id=\"head\">Última marcha confirmada</small><strong id=\"last\">Sin marchas</strong></div><button id=\"edit\" disabled>Corregir</button></div>\n</section>\n<section>\n<label for=\"query\" id=\"label\">Siguiente marcha</label>\n<input id=\"query\" type=\"search\" placeholder=\"Nº de repertorio o título\" autocomplete=\"off\" maxlength=\"160\" enterkeyhint=\"done\">\n<div id=\"picks\"></div><small id=\"source\"></small><label id=\"authorField\" hidden>Autor o compositor · opcional<input id=\"author\" maxlength=\"300\" autocomplete=\"off\" placeholder=\"Autor o compositor (opcional)\"></label>\n<div class=\"grid\"><label>Fase<select id=\"phase\"></select></label><button class=\"gold\" id=\"add\">Añadir</button></div>\n<button id=\"cancel\" class=\"wide\" hidden>Cancelar corrección</button>\n</section>\n<section><strong>Registro privado</strong> <small id=\"latest\"></small><div style=\"margin:12px 0\"><button type=\"button\" class=\"wide\" id=\"gps\">Registrar ubicación</button><small id=\"gpsInfo\" role=\"status\">GPS apagado</small><small>GPS real · Photon recibe las coordenadas para buscar la calle. © OpenStreetMap. Se borra al salir.</small></div>\n<div class=\"grid big\"><button data-mark=\"Tambor\" class=\"gold\">Tambor</button><button data-mark=\"Parada\" class=\"blue\">Parada</button></div>\n<div class=\"grid sub\"><button data-mark=\"Salida\">Salida</button><button id=\"note\">Nota</button><button data-mark=\"Recogida\">Recogida</button></div>\n<div id=\"notes\" hidden><input class=\"wide\" aria-label=\"Nota privada\" placeholder=\"Nota de práctica\" maxlength=\"500\" id=\"noteValue\"><button id=\"saveNote\" class=\"wide\">Guardar nota</button></div>\n<button id=\"undo\" class=\"wide\">Deshacer última marca privada</button>\n<small>Parada cierra la última marcha o el tambor y marca el inicio de la parada.</small></section>\n<section id=\"stats\"><h3>Historial de práctica</h3><p id=\"summary\"></p><ol id=\"timeline\"></ol></section>\n<button id=\"reset\" class=\"wide\">Reiniciar simulación</button><div id=\"confirm\" hidden><p>¿Borrar todos los registros de práctica?</p><div class=\"grid\"><button id=\"keep\">Cancelar</button><button id=\"clear\">Sí, reiniciar</button></div></div>\n</main>";
function cachedTitles(){
 try{
  const cache=JSON.parse(localStorage.getItem('jc_repertorio_activo_cache_v1'));
  if(!Array.isArray(cache?.marchas))return [];
  return cache.marchas.map(m=>({n:String(m.numero_repertorio||''),a:String(m.catalogo_marchas?.autor||'').trim(),t:String(m.catalogo_marchas?.titulo||'').trim()})).filter(x=>x.t&&x.n);
 }catch{return []}
}
function practicePage(items){
 const data=JSON.stringify(items).replace(/</g,'\\u003c');
 return page+'<script>'+practiceModel.toString()+'\n'+runPractice.toString()+'\nrunPractice('+data+');<\/script></body></html>';
}
const launch=document.getElementById('jc-practice-start'),box=document.getElementById('jc-practice'),frame=document.getElementById('jc-practice-frame');
if(!launch||!box||!frame)return;
async function street(p){
   const url=new URL('https://photon.komoot.io/reverse');
   url.search=new URLSearchParams({lat:p.gps_lat.toFixed(5),lon:p.gps_lon.toFixed(5),limit:3,radius:0.06});
   const res=await fetch(url,{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
   if(!res.ok)throw Error();
   for(const {properties:a} of (await res.json()).features){
     const road=a.street||(a.osm_key==='highway'&&a.name);
     if(road)return [road,a.city||a.town||a.village].filter(Boolean).join(' · ').slice(0,240);
   }
   return null;
 }

let session;
window.addEventListener('message',e=>{
 if(!box.open||e.source!==frame.contentWindow||active())return;
 const action=e.data?.jcPractice;
 if(action==='stop'){session=null;return}
 if(action==='start')session={};
 else if(action!=='capture'||!session||!Number.isSafeInteger(e.data.token))return;
 const current=session, token=action==='start'?0:e.data.token;
 const send=(label,denied=false)=>{
   if(box.open&&session===current&&!active())frame.contentWindow.postMessage({jcPractice:'result',token,label,denied},'*');
 };
 const fail=err=>send(err.code===1?'Permiso denegado. Revisa la ubicación del sitio.':'Sin posición GPS',err.code===1);
 try{
   navigator.geolocation.getCurrentPosition(async p=>{
     if(session!==current||!box.open)return;
     const {latitude:gps_lat,longitude:gps_lon,accuracy}=p.coords;
     const precision=' · ±'+Math.ceil(accuracy)+' m';
     if(!token)return send('GPS activo'+precision);
     let road;
     try{road=await street({gps_lat,gps_lon})}catch{}
     send((road||'Calle sin identificar')+precision);
   },fail,{enableHighAccuracy:true,maximumAge:4000,timeout:8500});
 }catch{send('Ubicación no disponible',true)}
});
function active(){return !!procesionActiva||document.getElementById('jc-live').classList.contains('live-on')}
function leave(){
 if(confirm('¿Salir de la simulación y borrar esta práctica?'))box.close();
}
box.addEventListener('cancel',e=>{e.preventDefault();leave()});
box.addEventListener('close',()=>{session=null;frame.removeAttribute('srcdoc');document.body.classList.remove('jc-practicing');launch.focus()});
document.getElementById('jc-practice-close').onclick=leave;
launch.onclick=()=>{
 if(active()){alert('Hay un directo activo. El simulador solo está disponible fuera del directo.');return}
 if(box.open)return;
 frame.srcdoc=practicePage(cachedTitles());
 box.showModal();
 document.body.classList.add('jc-practicing');
};
new MutationObserver(()=>{if(box.open&&active()){box.close();alert('Se ha activado un directo. Se ha cerrado la práctica.')}}).observe(document.getElementById('jc-live'),{attributes:true,attributeFilter:['class']});
})();