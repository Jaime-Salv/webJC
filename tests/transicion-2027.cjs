const assert=require('node:assert/strict');
const D=require('../js/admin-attendance-data.js');
const events=[{id:'old',tipo:'ensayo',inicio:'2026-01-01'},{id:'new',tipo:'actuacion',inicio:'2027-01-01'}];
const base={events,profiles:[],fichas:[],roster:[],answers:[],attendance:[],justifications:[],manualMembers:[{id:'actual',nombre:'Actual',instrumento:'Trompeta',activo:true},{id:'baja',nombre:'Baja',instrumento:'Corneta',activo:false}],manualAttendance:[{evento_id:'old',musico_id:'baja',estado:'presente',instrumento_registro:'Clarinete'}],manualRoster:[{evento_id:'new',musico_id:'actual',instrumento:'Trombón',origen:'convocatoria'}]};
let rows=D.build(base);assert.equal(rows[0].total,1);assert.equal(rows[0].yes,1);assert.equal(rows[0].rows[0].instrumento,'Clarinete');assert.equal(rows[0].rows[0].id,'pin:baja');assert.equal(rows[1].total,1);assert.equal(rows[1].miss,1);assert.equal(rows[1].rows[0].instrumento,'Trombón');
const after=D.build({...base,manualMembers:base.manualMembers.map(m=>({...m,activo:!m.activo,instrumento:'Otro'}))});assert.deepEqual(rows,after);
assert.equal(D.build({...base,manualRoster:[],manualAttendance:[]})[0].total,0);
const dup=D.build({...base,manualRoster:[...base.manualRoster,{evento_id:'old',musico_id:'baja',instrumento:'Clarinete'}]});assert.equal(dup[0].total,1);
console.log('OK: histórico PIN no cambia con altas, bajas o instrumento actual; falta de evidencia no inventa asistencia; no duplica.');
