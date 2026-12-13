import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {browserOptions,webOrigin} from './environment.mjs';
const browser=await chromium.launch(browserOptions),c=await browser.newContext({viewport:{width:411,height:850}}),p=await c.newPage();
const ready=()=>p.waitForFunction(()=>document.querySelector('#app').dataset.busy!=='true');const click=async s=>{await ready();await p.locator(s).first().click();await ready();};
try{
 await p.goto(webOrigin);await p.locator('#next-dialog input').fill('DailyProof');await click('#next-dialog button.primary');await p.locator('[data-nav="modes"]').waitFor();
 const id=await p.evaluate(async()=>(await(await fetch('/api/web/v3/account/sessions')).json()).activeId);
 const snap=()=>p.evaluate(async id=>(await(await fetch('/api/web/v3/bootstrap',{headers:{'X-Symbols-Account':id}})).json()),id);
 await click('[data-nav="quests"]');assert.equal(await p.locator('.quest-card').count(),3);await click('[data-nav="home"]');await click('[data-promo]');await p.locator('#promo-code').fill('100');await click('#promo-form button');
 const total=s=>BigInt(s.profile.balanceCents)+BigInt(s.profile.rubyReserveCents??0);const before=await snap();await click('[data-wheel]');assert.match(await p.locator('#spin-wheel').innerText(),/бесплатно/);
 const spin=async()=>{const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/commands/wheel')&&r.status()===200),click('#spin-wheel')]);return r.json();};
 const free=await p.evaluate(async id=>{const r=await fetch('/api/web/v3/commands/wheel',{method:'POST',headers:{'Content-Type':'application/json','X-Symbols-Account':id,'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({free:true})});if(!r.ok)throw Error('Second-device spin failed');return r.json();},id);assert.equal(free.paid,false);await click('#spin-wheel');await p.locator('.dialog-error').waitFor();assert.equal(total(await snap()),total(before)+BigInt(free.prize*100));assert.match(await p.locator('#spin-wheel').innerText(),/25/);
 const paid=await spin();assert.equal(paid.paid,true);assert.equal(total(await snap()),total(before)+BigInt((free.prize+paid.prize)*100)-2500n);await p.screenshot({path:'artifacts/daily-wheel.png'});
 await p.reload();await p.locator('[data-nav="modes"]').waitFor();await click('[data-wheel]');assert.match(await p.locator('#spin-wheel').innerText(),/25/);await fs.writeFile('artifacts/daily-report.json',JSON.stringify({passed:true,checks:['three daily tasks','one free spin across devices','stale free button refreshes without charging','paid spin exactly 25','exact huge wallet','free use persists after reload']}));console.log('Daily UI PASS');
}finally{await c.close();await browser.close();}
