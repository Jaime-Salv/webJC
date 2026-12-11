module.exports=()=>{
 const uid='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',eid='00000000-0000-4000-8000-000000000010';
 const now=Date.now();
 const ev={id:eid,titulo:'Ensayo general de la banda',tipo:'actuacion',inicio:new Date(now+3600000).toISOString(),fin:new Date(now+7200000).toISOString(),limite_respuesta:new Date(now+3500000).toISOString(),lugar:'Local de ensayo',notas:'Traer partituras',estado:'publicado',radio_m:150,latitud:36.778,longitud:-6.35,fichaje_abierto:false,abierto_hasta:null};
 window.testData={uid,other,eid,role:location.pathname.includes('/admin.html')?'admin':'musico',events:[ev],profiles:[{id:uid,rol:'admin',es_musico:true,username:'Jaime',email:'test@example.invalid'},{id:other,rol:'musico',es_musico:true,username:'Músico de prueba'}],fichas:[{usuario_id:uid,nombre:'Jaime',instrumento:'Clarinete',incorporacion:2014}],responses:[],attendance:[],calls:[]};
 const state=window.testData;state.details=[];state.justifications=[];state.notices=[];state.reportRows=[];state.manualMembers=[];state.manualAttendance=[];state.processions=[];state.concerts=[];state.settings=[{id:1,latitud:null,longitud:null,radio_m:150}];
 function from(table){let filters=[];let single=false;let mutation=null;let range=null;let limit=null;let countOnly=false;
  const q=new Proxy({}, {get(t,p){if(p==='then')return (resolve,reject)=>{
    if(mutation){state.calls.push({a:table+':'+mutation.action,d:mutation.data});if(table==='maestro_procesiones'){if(mutation.action==='insert')state.processions.push({...mutation.data,id_procesion:51});else state.processions.filter(r=>filters.every(([k,v,op])=>op==='in'?v.includes(r[k]):op==='gte'?r[k]>=v:op==='lt'?r[k]<v:r[k]===v)).forEach(r=>Object.assign(r,mutation.data));}}
    let data=({banda_detalles:state.details,banda_justificaciones:state.justifications,banda_avisos:state.notices,conciertos:state.concerts,maestro_procesiones:state.processions,banda_ajustes:state.settings,perfiles:state.profiles,banda_eventos:state.events,banda_fichas:state.fichas,banda_respuestas:state.responses,banda_asistencias:state.attendance,banda_convocados:state.roster||[{evento_id:eid,usuario_id:uid},{evento_id:eid,usuario_id:other}],banda_auditoria:[]}[table]||[]).filter(r=>filters.every(([k,v,op])=>op==='in'?v.includes(r[k]):op==='gte'?r[k]>=v:op==='lt'?r[k]<v:r[k]===v));
    if(table==='perfiles'&&single)data=data.map(p=>({...p,rol:state.role}));
    const count=data.length;if(range)data=data.slice(range[0],range[1]+1);if(limit!==null)data=data.slice(0,limit);return Promise.resolve({data:countOnly?null:single?(data[0]||null):data,error:null,count}).then(resolve,reject);
   };
   return (...args)=>{if(p==='insert'||p==='update')mutation={action:p,data:Array.isArray(args[0])?args[0][0]:args[0]};if(['eq','in','gte','lt'].includes(p))filters.push([...args,p]);if(p==='range')range=args;if(p==='limit')limit=args[0];if(p==='select'&&args[1]?.head)countOnly=true;if(p==='maybeSingle'||p==='single')single=true;return q;};
  }});return q;
 }
 window.clienteSupabase={from,storage:{from:bucket=>({upload:async(path,file)=>{state.calls.push({a:'storage:upload',d:{bucket,path,name:file.name,type:file.type}});return state.uploadError?{error:{message:'Fallo de subida de prueba'}}:{error:null};},getPublicUrl:path=>({data:{publicUrl:'https://example.invalid/'+bucket+'/'+path}})})},rpc:async(name,{p_accion:a,p_datos:d,eid:liveEvent})=>{if(name==='banda_pin_admin'){state.calls.push({a:'pin:'+a,d});return {data:a==='listar'?state.manualMembers:a==='asistencias'?state.manualAttendance.filter(x=>x.evento_id===d.evento_id):{ok:true},error:null};}if(name==='iniciar_directo_programado'){state.calls.push({a:'empezar_directo',d:{evento_id:liveEvent}});const ev=state.events.find(e=>e.id===liveEvent),p=state.processions.find(p=>p.id_procesion===ev?.procesion_id)||{id_procesion:99,concierto_id:ev?.concierto_id,tipo:'Concierto',hermandad:'Concierto de prueba',localidad:'Sanlúcar'};p.estado='Activa';return {data:{directo:p,ya_activo:false},error:null};}state.calls.push({a,d});let data={ok:true};
  if(a==='detalle'){state.details=state.details.filter(x=>x.evento_id!==d.evento_id).concat({...d,actualizado_en:new Date().toISOString()});}
  if(a==='justificar'){state.justifications=state.justifications.filter(x=>x.evento_id!==d.evento_id||x.usuario_id!==uid).concat({...d,usuario_id:uid,estado:'pendiente',revision:'',actualizado_en:new Date().toISOString()});}
  if(a==='revisar'){state.justifications.filter(x=>x.evento_id===d.evento_id&&x.usuario_id===d.usuario_id).forEach(x=>Object.assign(x,{estado:d.estado,revision:d.revision}));}
  if(a==='informe')data=state.reportRows;
  if(a==='leer')state.notices.forEach(x=>{if(!d.id||String(x.id)===String(d.id))x.leido_en=new Date().toISOString();});
  if(a==='repetir')data={creados:2,existentes:0};
  if(a==='recordar')data={avisos:1};
  if(a==='ensayo'){data.id='00000000-0000-4000-8000-000000000011';}
  if(a==='rol'){const p=state.profiles.find(p=>p.id===d.usuario_id);if(p){p.rol=d.rol;p.es_musico=d.es_musico;}if(d.usuario_id===uid)state.role=d.rol;}
  if(a==='respuesta'){state.responses=[{evento_id:d.evento_id,usuario_id:uid,respuesta:d.respuesta,actualizado_en:new Date().toISOString()}];}
  if(a==='fichar'){state.attendance=[{evento_id:d.evento_id,usuario_id:uid,estado:'presente',metodo:'qr',registrado_en:new Date().toISOString()}];data.estado='presente';}
  if(a==='abrir'){ev.fichaje_abierto=true;ev.abierto_hasta=new Date(now+3600000).toISOString();}
  if(a==='qr')data={token:'00000000-0000-4000-8000-000000000020',expira:new Date(Date.now()+60000).toISOString(),servidor:new Date().toISOString()};
  return {data,error:null};},auth:{getSession:async()=>({data:{session:{access_token:'test-token',user:{id:uid,email:'test@example.invalid',user_metadata:{}}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})}};
 navigator.geolocation.getCurrentPosition=()=>{throw Error('No debe solicitarse geolocalización.');};
};