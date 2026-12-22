const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = (file) => fs.readFileSync(path.join(__dirname,'..',file),'utf8');

function contexto(file, resolver) {
  const elements = new Map(), calls = [];
  const document = { addEventListener(){}, getElementById(id) {
    if (!elements.has(id)) elements.set(id,{innerHTML:'',textContent:'',value:'',style:{},dataset:{}});
    return elements.get(id);
  }};
  const clienteSupabase = {from(table) {
    const call = {table}; calls.push(call);
    const query = {select(){return this},eq(){return this},gte(){return this},order(){return this},
       update(value){call.update=value;return this},
       maybeSingle(){return Promise.resolve(resolver(call))},single(){return Promise.resolve(resolver(call))},
       then(ok,err){return Promise.resolve(resolver(call)).then(ok,err)}
    };return query;
  }};
  const context = vm.createContext({document,window:{location:{search:'?id=7',origin:'https://example.test'}},URLSearchParams,URL,clienteSupabase,console,Intl,Date,confirm:()=>true,alert(){}});
  vm.runInContext(src(file),context);
  return {context,calls,el:(id)=>document.getElementById(id)};
}
const concert = {id_concierto:7,titulo:'Concierto de prueba',estado:'Publicado',fecha:'2027-01-15',hora:'20:00',lugar:'Auditorio',descripcion:'Invitación pública',programa_publicado:false};
const work = {orden:1,titulo:'Obra privada',compositor:'Autor privado'};

test('Un anuncio se abre sin consultar ni revelar el programa oculto',async()=>{
  const {context,calls,el}=contexto('js/concierto.js',({table})=>({data:table==='conciertos'?concert:[work]}));
  await context.cargarConcierto();
  const html=el('contenido-concierto').innerHTML;
  assert.match(html,/Concierto de prueba/);
  assert.match(html,/Invitación pública/);
  assert.match(html,/Compartir/);
  assert.match(html,/se publicará poco antes/);
  assert.doesNotMatch(html,/Obra privada|Ver programa/);
  assert.deepEqual(calls.map(x=>x.table),['conciertos']);
});
test('El mismo enlace muestra el programa publicado y no abre borradores',async()=>{
  let state={...concert,programa_publicado:true};
  const {context,el}=contexto('js/concierto.js',({table})=>({data:table==='conciertos'?state:[work]}));
  await context.cargarConcierto();
  assert.match(el('contenido-concierto').innerHTML,/Obra privada/);
  assert.match(el('contenido-concierto').innerHTML,/Autor privado/);
  state={...state,estado:'Borrador'};
  await context.cargarConcierto();
  assert.match(el('contenido-concierto').innerHTML,/Concierto no disponible/);
  assert.doesNotMatch(el('contenido-concierto').innerHTML,/Obra privada/);
});
test('La portada enlaza el anuncio aunque no se publique el programa',async()=>{
  const {context,calls,el}=contexto('js/hub.js',({table})=>({data:table==='conciertos'?[concert]:[]}));
  await context.cargarProximasActuaciones();
  const html=el('grid-proximas-home').innerHTML;
  assert.match(html,/concierto.html\?id=7/);
  assert.match(html,/Ver concierto/);
  assert.match(html,/Programa pendiente de publicación/);
  assert.match(html,/Invitación pública/);
  assert.ok(!calls.some(c=>c.table==='concierto_obras'));
});
test('Admin: publicación independiente y reversible sin editar los metadatos ni las obras',async()=>{
  let state={...concert};
  const {context,calls,el}=contexto('js/admin.js',({table,update})=>{
    if(table==='conciertos'&&update)state={...state,...update};
    return {data:state};
  });
  context.fixture={...concert};
  vm.runInContext('conciertoAdminActual=fixture; pintarEstadoProgramaConciertoAdmin(0);',context);
  assert.equal(el('alternar-programa-concierto-admin').disabled,true);
  context.pintarEstadoProgramaConciertoAdmin(1);
  assert.equal(el('alternar-programa-concierto-admin').disabled,false);
  await context.alternarProgramaConciertoAdmin();
  assert.equal(state.programa_publicado,true);
  assert.equal(el('alternar-programa-concierto-admin').textContent,'Ocultar programa');
  await context.alternarProgramaConciertoAdmin();
  assert.equal(state.programa_publicado,false);
  assert.equal(state.estado,'Publicado');
  assert.equal(el('alternar-programa-concierto-admin').textContent,'Publicar programa');
  assert.equal(JSON.stringify(calls.map(x=>x.update)),JSON.stringify([{programa_publicado:true},{programa_publicado:false}]));
});
