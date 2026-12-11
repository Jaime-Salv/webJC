/* Smoke test of the actual administration with a completely mocked database. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fixture=require('./helpers/banda-fixture.cjs');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.hostname!=='127.0.0.1'||url.pathname==='/js/config.js'||url.pathname==='/sw.js')return route.fulfill({status:200,body:'',contentType:'application/javascript'});return route.continue();});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(fixture);
  await page.addInitScript(()=>{testData.manualMembers=[{id:'00000000-0000-4000-8000-000000000033',nombre:'Músico PIN prueba',instrumento:'Trompeta',activo:true,tiene_pin:true}];const e=testData.events[0];e.inicio=new Date(Date.now()+300000).toISOString();e.fin=new Date(Date.now()+7200000).toISOString();testData.manualAttendance=[{evento_id:e.id,musico_id:testData.manualMembers[0].id,estado:'presente',metodo:'pin',registrado_en:new Date().toISOString()}];});
  await page.goto('http://127.0.0.1:8090/templates/admin.html');
  await page.locator('body.jc-gestion-v2').waitFor();
  await page.waitForFunction(()=>document.getElementById('jc-count-members').textContent==='3');
  const nav=page.locator('#jc-v2-nav');
  await nav.locator('[data-jc-route=musicos]').click();await page.locator('#jc-member-directory').getByText('Músico PIN prueba',{exact:true}).waitFor();
  await page.locator('#jc-member-search').fill('Trompeta');assert.equal(await page.locator('#jc-member-directory .jc-member-card').count(),1);
  await nav.locator('[data-jc-route=agenda]').click();await page.locator('#jc-agenda-day [data-jc-day-event]').first().waitFor();
  await page.locator('#jc-agenda-day [data-jc-day-event]').first().click();await page.locator('#ba-detail [data-action=open]').waitFor();
  assert.equal(await page.locator('[data-operation-panel=control]').isVisible(),true);
  await page.locator('#jc-event-search').fill('no coincide');assert.equal(await page.locator('#ba-events [data-select]').count(),0);
  await page.locator('#jc-event-search').fill('');assert.equal(await page.locator('#ba-events [data-select]').count(),1);
  await nav.locator('[data-jc-route=musical]').click();await page.locator('[data-jc-legacy=repertorios]').click();assert.equal(await page.locator('[data-admin-view=repertorios]').isVisible(),true);
  await nav.locator('[data-jc-route=configuracion]').click();await page.locator('[data-jc-legacy=temporadas]').click();assert.equal(await page.locator('[data-admin-view=temporadas]').isVisible(),true);
  await page.setViewportSize({width:390,height:844});await page.locator('#jc-mobile-nav [data-jc-route=inicio]').click();
  await page.locator('#jc-more-toggle').click();await page.locator('#jc-more-menu [data-jc-route=estadisticas]').click();await page.locator('#jc-att-query').waitFor();
  await page.locator('[data-jc-op=historial]').click();assert.equal(await page.locator('[data-operation-panel=historial] #jc-att-query').isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('OK: navegación, directorio PIN, calendario, filtros, repertorios, temporadas y móvil.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
