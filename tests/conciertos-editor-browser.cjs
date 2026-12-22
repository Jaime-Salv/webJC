/* Prueba de interfaz aislada. El cliente Supabase es un doble en memoria: nunca escribe producción. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const baseCSS=process.env.JC_CSS_DIR||path.join(root,'css');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const html=fs.readFileSync(path.join(root,'templates/admin.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
  await page.route('**/*',r=>r.abort());
  await page.setContent(html);
  for(const name of ['style.css','admin-audit-1.css','admin-audit-2.css','admin-refresh.css','admin-banda-layout.css','admin-gestion-v2.css']){
   const file=path.join(baseCSS,name);if(fs.existsSync(file))await page.addStyleTag({path:file});
  }
  await page.addStyleTag({path:path.join(root,'css/admin-conciertos.css')});
  await page.evaluate(()=>{
   document.body.classList.add('jc-gestion-v2');
   document.querySelectorAll('.admin-view').forEach(e=>e.classList.toggle('activa',e.dataset.adminView==='conciertos'));
   window.db={conciertos:[{id_concierto:1,titulo:'Concierto histórico',fecha:'2026-03-10',archivado:true,estado:'Publicado',programa_publicado:true},{id_concierto:2,titulo:'Concierto pendiente',fecha:'2027-01-15',estado:'Borrador',programa_publicado:false}],concierto_obras:[{id_obra:10,id_concierto:1,orden:1,titulo:'Obra histórica',compositor:'Autor original',descripcion:'Descripción histórica'}]};
   window.writes=[];
   window.clienteSupabase={from(table){
    let mode='read',payload,filters=[];
    const result=single=>{
     const rows=db[table];let found=rows.filter(r=>filters.every(([k,v])=>String(r[k])===String(v)));
     if(mode==='insert'){payload=[].concat(payload);found=payload.map(r=>({...r,[table==='conciertos'?'id_concierto':'id_obra']:Math.max(20,...rows.map(x=>x[table==='conciertos'?'id_concierto':'id_obra']))+1}));rows.push(...found);writes.push({table,mode,payload:structuredClone(payload)});}
     if(mode==='update'){found.forEach(r=>Object.assign(r,payload));writes.push({table,mode,payload:structuredClone(payload),filters});}
     if(mode==='delete'){db[table]=rows.filter(r=>!found.includes(r));writes.push({table,mode,filters});}
     return {data:single?found[0]:found,error:null};
    };
    return {select(){return this},order(){return this},eq(k,v){filters.push([k,v]);return this},insert(p){mode='insert';payload=p;return this},update(p){mode='update';payload=p;return this},delete(){mode='delete';return this},single(){return Promise.resolve(result(true))},then(ok,err){return Promise.resolve(result(false)).then(ok,err)}};
   }};
  });
  await page.addScriptTag({path:path.join(root,'js/admin.js')});
  await page.evaluate(()=>cargarConciertosAdmin());
  await page.locator('#jc-concert-current').getByText('Concierto pendiente').waitFor();
  assert.equal(await page.locator('#jc-concert-past').getByText('Concierto histórico').count(),1);
  const checkOverflow=async()=>assert.equal(await page.evaluate(()=>{let e=document.querySelector('#panel-conciertos-admin');return e.scrollWidth<=e.clientWidth+1;}),true);
  await checkOverflow();
  await page.getByRole('button',{name:'+ Nuevo concierto',exact:true}).click();
  assert.equal(await page.locator('#jc-concert-status').textContent(),'Sin guardar');
  assert.equal(await page.locator('[data-concert-tab="programa"]').isDisabled(),true);
  await page.locator('#concierto-titulo').fill('Concierto de prueba');
  await page.locator('#jc-concert-announce').click();
  assert.equal(await page.evaluate(()=>writes.length),0);
  assert.match(await page.locator('#estado-concierto-admin').textContent(),/completa fecha/);
  await page.locator('#jc-concert-save').click();
  await page.locator('#jc-concert-editor-title').getByText('Concierto de prueba').waitFor();
  await page.locator('[data-concert-panel="programa"]').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>db.conciertos.at(-1).estado),'Borrador');
  assert.equal(await page.evaluate(()=>db.conciertos.at(-1).programa_publicado),false);
  await page.getByRole('button',{name:'+ Añadir obra'}).click();
  await page.locator('#obra-titulo').fill('Obra de prueba');
  await page.locator('#obra-compositor').fill('Autor A');
  await page.locator('#jc-concert-work-save').click();
  await page.locator('#lista-obras-concierto-admin').getByText('Obra de prueba').waitFor();
  const idObra=await page.evaluate(()=>db.concierto_obras.at(-1).id_obra);
  await page.locator('#lista-obras-concierto-admin').getByRole('button',{name:'Editar'}).click();
  await page.locator('#obra-compositor').fill('Autor B');
  await page.locator('#jc-concert-work-save').click();
  await page.locator('#lista-obras-concierto-admin').getByText('Autor B').waitFor();
  assert.equal(await page.evaluate(()=>db.concierto_obras.at(-1).id_obra),idObra);
  await page.locator('[data-concert-tab="datos"]').click();
  await page.locator('#concierto-fecha').fill('2027-04-04');
  await page.locator('#concierto-hora').fill('20:00');await page.locator('#concierto-fin-hora').fill('21:30');
  await page.locator('#concierto-lugar').fill('Auditorio');
  await page.locator('#jc-concert-save').click();
  await page.locator('#estado-concierto-admin').getByText('Borrador guardado.').waitFor();
  await page.locator('[data-concert-tab="publicacion"]').click();
  assert.equal(await page.locator('#jc-concert-sharing').isVisible(),false);
  await page.locator('#jc-concert-publish').click();
  await page.locator('#jc-concert-sharing').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>db.conciertos.at(-1).programa_publicado),false);
  await page.locator('#alternar-programa-concierto-admin').click();
  await page.getByRole('button',{name:'Ocultar programa',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>db.conciertos.at(-1).programa_publicado),true);
  await page.locator('#alternar-programa-concierto-admin').click();
  await page.getByRole('button',{name:'Publicar programa',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>db.conciertos.at(-1).estado),'Publicado');
  assert.equal(await page.evaluate(()=>db.concierto_obras.at(-1).id_obra),idObra);
  await checkOverflow();
  if(process.env.JC_SCREENSHOTS)await page.screenshot({path:process.env.JC_SCREENSHOTS+'/publicacion-mobile.png',fullPage:true});
  await page.locator('[data-concert-tab="datos"]').click();
  if(process.env.JC_SCREENSHOTS)await page.screenshot({path:process.env.JC_SCREENSHOTS+'/datos-mobile.png',fullPage:true});
  await page.setViewportSize({width:1280,height:850});await checkOverflow();
  if(process.env.JC_SCREENSHOTS)await page.screenshot({path:process.env.JC_SCREENSHOTS+'/datos-desktop.png',fullPage:true});
  await page.locator('[data-concert-tab="programa"]').click();await checkOverflow();
  if(process.env.JC_SCREENSHOTS)await page.screenshot({path:process.env.JC_SCREENSHOTS+'/programa-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Todos los conciertos'}).click();
  assert.equal(await page.locator('#jc-concert-list').isVisible(),true);
  assert.equal(await page.evaluate(()=>db.concierto_obras[0].descripcion),'Descripción histórica');
  assert.equal(await page.evaluate(()=>db.conciertos[0].archivado),true);
  assert.deepEqual(errors,[]);
  console.log('OK: creación, validación, borrador, edición de obras, publicación independiente, histórico y anchuras 390/1280.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
