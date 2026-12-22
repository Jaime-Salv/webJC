const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../js/admin.js'),'utf8');
function fixture(){
 const els=new Map(),write=[],confirmations=[];
 const node=(id)=>{if(!els.has(id))els.set(id,{value:'',hidden:false,disabled:false,textContent:'',innerHTML:'',style:{},dataset:{},files:[],classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return[]},checkValidity(){return true},reportValidity(){},appendChild(){},focus(){},removeAttribute(){},getContext(){return {clearRect(){}}},setAttribute(k,v){this[k]=v}});return els.get(id)};
 node('jc-concert-work-form').hidden=true;
 const panels=['datos','programa','publicacion'].map(name=>{const e=node('panel-'+name);e.dataset.concertPanel=name;return e});
 const tabs=['datos','programa','publicacion'].map(name=>{const e=node('tab-'+name);e.dataset.concertTab=name;return e});
 const document={getElementById:node,createElement:()=>({}),addEventListener(){},dispatchEvent(){},querySelector(){return null},querySelectorAll(q){return q==='[data-concert-panel]'?panels:q==='[data-concert-tab]'?tabs:[]}};
 const db={conciertos:[{id_concierto:1,titulo:'Histórico',archivado:true,estado:'Publicado',programa_publicado:true,fecha:'2026-03-10'}],concierto_obras:[{id_obra:1,id_concierto:1,orden:1,titulo:'Obra histórica',compositor:'Autor original',descripcion:'Datos originales'}]};
 const clienteSupabase={from(table){
  let mode='read',payload,filters=[];
  const result=single=>{
   const rows=db[table];let found=rows.filter(r=>filters.every(([k,v])=>String(r[k])===String(v)));
   if(mode==='insert'){found=[].concat(payload).map(r=>({...r,[table==='conciertos'?'id_concierto':'id_obra']:Math.max(20,...rows.map(x=>x[table==='conciertos'?'id_concierto':'id_obra']))+1}));rows.push(...found);write.push({table,mode,payload});}
   if(mode==='update'){found.forEach(r=>Object.assign(r,payload));write.push({table,mode,payload,filters});}
   if(mode==='delete'){db[table]=rows.filter(r=>!found.includes(r));write.push({table,mode,filters});}
   return {data:single?found[0]:found,error:null};
  };
  return {select(){return this},order(){return this},eq(k,v){filters.push([k,v]);return this},insert(p){mode='insert';payload=p;return this},update(p){mode='update';payload=p;return this},delete(){mode='delete';return this},single(){return Promise.resolve(result(true))},then(ok,err){return Promise.resolve(result(false)).then(ok,err)}};
 }};
 let accept=true;const c=vm.createContext({document,clienteSupabase,console,Date,URL,Event:class {},window:{location:{origin:'https://example.test'}},confirm(msg){confirmations.push(msg);return accept},alert(){}});
 vm.runInContext(src,c);
 return {c,node,db,write,confirmations,deny(){accept=false}};
}
test('nuevo concierto: borrador por defecto, no publica sin fecha y horario, histórico intacto',async()=>{
 const {c,node,db,write}=fixture();await c.cargarConciertosAdmin();c.nuevoConciertoAdmin();
 assert.equal(node('tab-programa').disabled,true);
 node('concierto-titulo').value='Nuevo concierto';
 assert.equal(await c.guardarConciertoAdmin('Publicado'),false);
 assert.equal(write.length,0);
 assert.equal(await c.guardarConciertoAdmin(),true);
 assert.equal(db.conciertos.at(-1).estado,'Borrador');
 assert.equal(db.conciertos.at(-1).programa_publicado,false);
 assert.equal(node('panel-programa').hidden,false);
 assert.equal(db.conciertos[0].archivado,true);
 assert.match(node('jc-concert-past').innerHTML,/Histórico/);
});
test('publicación directa sin obras, edición posterior y visibilidad reversible del repertorio',async()=>{
 const {c,node,db,write}=fixture();c.nuevoConciertoAdmin();
 for(const [id,value] of Object.entries({'concierto-titulo':'Nuevo concierto','concierto-fecha':'2027-01-15','concierto-hora':'20:00','concierto-fin-hora':'21:00','concierto-lugar':'Auditorio'}))node(id).value=value;
 assert.equal(await c.guardarConciertoAdmin('Publicado'),true);
 assert.equal(node('panel-publicacion').hidden,false);
 assert.equal(node('jc-concert-sharing').hidden,false);
 assert.equal(node('alternar-programa-concierto-admin').disabled,true);
 c.abrirPestanaConciertoAdmin('programa');c.abrirFormularioObraConciertoAdmin();
 node('obra-titulo').value='Obra nueva';node('obra-compositor').value='Autor A';await c.guardarObraConciertoAdmin();
 const id=db.concierto_obras.at(-1).id_obra;
 assert.equal(db.concierto_obras.at(-1).orden,1);
 c.abrirFormularioObraConciertoAdmin(id);node('obra-compositor').value='Autor B';await c.guardarObraConciertoAdmin();
 assert.equal(db.concierto_obras.at(-1).id_obra,id);
 assert.equal(db.concierto_obras.at(-1).compositor,'Autor B');
 assert.equal(db.concierto_obras[0].descripcion,'Datos originales');
 assert.equal(write.filter(w=>w.table==='concierto_obras'&&w.mode==='delete').length,0);
 await c.alternarProgramaConciertoAdmin();assert.equal(db.conciertos.at(-1).programa_publicado,true);
 await c.alternarProgramaConciertoAdmin();assert.equal(db.conciertos.at(-1).programa_publicado,false);
 assert.equal(db.conciertos.at(-1).estado,'Publicado');
});
test('advierte al volver al listado con cambios sin guardar',()=>{
 const {c,node,deny,confirmations}=fixture();c.nuevoConciertoAdmin();node('concierto-titulo').value='No guardado';deny();c.volverListadoConciertosAdmin();assert.equal(node('jc-concert-editor').hidden,false);assert.equal(node('concierto-titulo').value,'No guardado');assert.match(confirmations.at(-1),/sin guardar/);
});
