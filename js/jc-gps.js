// Solo se solicita posición al activar el control y al marcar un evento.
(() => {
 const toggle=document.getElementById('jc-gps');
 const status=document.getElementById('jc-gps-status');
 const pending=document.getElementById('jc-gps-pending');
 const active=()=>procesionActiva?.id_procesion;
 let session=null, busy=false, prefix;
 const options={enableHighAccuracy:true,maximumAge:4000,timeout:8500};
 function stop(){
   session=null;
   toggle.checked=false;
   status.textContent='GPS apagado';
 }
 function failure(error){
   if(error.code===1){
     stop();
     status.textContent='Ubicación denegada. Revisa los permisos del navegador.';
   }else status.textContent='Sin posición. Se reintentará en la próxima marca.';
 }
 toggle.onchange=()=>{
   stopIfUnavailable();
   if(!toggle.checked||!active()||!prefix)return stop();
   if(!navigator.geolocation){stop();status.textContent='GPS no disponible';return}
   const current=session={pid:active()};
   status.textContent='Buscando ubicación…';
   try{
     navigator.geolocation.getCurrentPosition(p=>{
       if(current===session)status.textContent='GPS activo · ±'+Math.ceil(p.coords.accuracy)+' m';
     },e=>{if(current===session)failure(e)},options);
   }catch{failure({code:1})}
 };
 function stopIfUnavailable(){
   if(session&&session.pid!==active())stop();
 }
 function capture(id,march=false){
   stopIfUnavailable();
   if(!session)return;
   const current=session, key=prefix+id, start=Date.now();
   status.textContent='Buscando ubicación…';
   try{
     navigator.geolocation.getCurrentPosition(p=>{
       const {latitude:gps_lat,longitude:gps_lon,accuracy:gps_m}=p.coords;
       if(Math.abs(p.timestamp-start)>10000){if(session===current)failure({});return}
       try{
         localStorage.setItem(key,JSON.stringify({id,pid:current.pid,march,
           point:{gps_lat,gps_lon,gps_m,gps_fecha:new Date(p.timestamp).toISOString()}}));
         if(session===current)status.textContent='GPS activo · ±'+Math.ceil(gps_m)+' m';
         sync();
       }catch{pending.textContent='No se pudo guardar la ubicación en el dispositivo.'}
     },e=>{if(current===session)failure(e)},options);
   }catch{failure({code:1})}
 }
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
 const keys=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix));
 async function sync(){
   if(!prefix||busy)return;
   busy=true;
   let changed=false;
   try{
     for(const k of keys()){
       if(!navigator.onLine)break;
       const item=JSON.parse(localStorage.getItem(k));
       if(!item)continue;
       const {pid,id,march,point}=item;
       if(Date.now()-Date.parse(point.gps_fecha)>7*86400000){localStorage.removeItem(k);continue}
       let query=clienteSupabase.from('jc_bitacora').select(march?'id,calle,repertorio_transaccional!inner(id_operacion_cliente)':'id,calle')
         .eq('id_procesion',pid).eq('anulado',false);
       const {data,error}=await query.eq(march?'repertorio_transaccional.id_operacion_cliente':'id',id).maybeSingle();
       if(error||!data)continue;
       if(!item.saved){
         const saved=await clienteSupabase.from('jc_bitacora').update(point).eq('id',data.id).select('id').single();
         if(saved.error)continue;
         item.saved=true;
         localStorage.setItem(k,JSON.stringify(item));
         changed=true;
       }
       if(data.calle===null){
         let calle;
         try{calle=await street(point)}catch{
           item.tries=(item.tries||0)+1;
           if(item.tries<3){localStorage.setItem(k,JSON.stringify(item));break}
         }
         if(calle){
           const result=await clienteSupabase.from('jc_bitacora').update({calle}).eq('id',data.id).is('calle',null);
           if(result.error)continue;
           changed=true;
           if(session?.pid===pid)status.textContent='Última calle · '+calle+' · ±'+Math.ceil(point.gps_m)+' m';
         }
         await new Promise(resolve=>setTimeout(resolve,1100));
       }
       localStorage.removeItem(k);
     }
     const n=keys().length;
     pending.textContent=n?'Ubicaciones pendientes en este móvil · '+n:'';
   }catch{pending.textContent='No se ha podido sincronizar el GPS.'}
   finally{busy=false;if(changed)window.jcRegistro?.refresh()}
 }
 document.addEventListener('admin:ready',()=>{
   if(perfilActual?.rol!=='admin')return;
   prefix='jc:gps:'+usuarioActual.id+':';
   window.jcGPS={capture,stop,sync,stopIfUnavailable};
   window.addEventListener('online',sync);
   window.addEventListener('pagehide',stop);
   setInterval(sync,20000);
   sync();
 },{once:true});
})();