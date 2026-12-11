const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('Agenda abre la ficha o el QR usando eventos existentes',()=>{const html=read('templates/admin.html'),js=read('js/admin-agenda.js');assert.ok(html.includes('id="jc-agenda-day"'));assert.ok(js.includes("data-jc-day-event"));assert.ok(js.includes("data-jc-day-qr"));assert.ok(js.includes("'banda:qr-evento':'banda:select'"));});
test('Exportación Excel se carga solo a demanda',()=>{const html=read('templates/admin.html'),js=read('js/admin-asistencia-analytics.js');assert.ok(!html.includes('xlsx.full.min.js'));assert.ok(js.includes('await loadExcel()'));});
test('Consulta de auditoría se limita y difiere hasta abrir detalles',()=>{const js=read('js/admin-banda.js');assert.ok(js.includes("auditPanel.addEventListener('toggle',loadAudit)"));assert.ok(js.includes("if(!auditPanel.open||auditHost.dataset.loaded)return"));assert.ok(js.includes(".limit(100)"));});