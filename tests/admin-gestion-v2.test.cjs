const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('Gestión v2 conserva el contrato de navegación y formularios',()=>{
 const html=read('templates/admin.html');
 for(const id of ['ba-qr-dialog','ba-form','agenda-rehearsal','agenda-procession','ba-mm-form','ba-member-form','ficha-id-marcha','select-concierto-admin','bp-report-form'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const target of ['resumen','banda','usuarios','catalogo','conciertos','directo'])assert.ok(html.includes('data-admin-target="'+target+'"'));
 const scripts=['admin.js','admin-banda-layout.js','admin-banda.js','admin-agenda.js','admin-gestion-v2.js'];
 for(const file of scripts)assert.doesNotThrow(()=>new (require('node:vm').Script)(read('js/'+file)),file);
 assert.ok(html.indexOf('admin-banda-layout.js')<html.indexOf('admin-gestion-v2.js'));
 assert.ok(html.indexOf('admin-asistencia-analytics.js')<html.indexOf('admin-gestion-v2.js'));
});
test('La lista y apertura del QR respetan el margen de ensayo',()=>{
 const js=read('js/admin-banda.js');
 assert.ok(js.includes("Date.parse(e.fin)+(e.tipo==='ensayo'?1800000:0)<=Date.now()"));
 assert.ok(js.includes("Date.parse(ev.fin)+(ev.tipo==='ensayo'?1800000:0)<=Date.now()"));
});