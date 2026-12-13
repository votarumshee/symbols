import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {browserOptions,webOrigin} from './environment.mjs';
const browser=await chromium.launch(browserOptions),c=await browser.newContext({viewport:{width:411,height:850},reducedMotion:'reduce'}),p=await c.newPage();
const click=async s=>{await p.waitForFunction(()=>document.querySelector('#app').dataset.busy!=='true');await p.locator(s).first().click();await p.waitForFunction(()=>document.querySelector('#app').dataset.busy!=='true');};
const cell=(side,i)=>`[data-side="${side}"][data-index="${i}"]`;
const place=async(type,side,i,dir)=>{await click('[data-piece="'+type+'"]');await click(cell(side,i));if(dir!==undefined)await click('[data-direction="'+dir+'"]');};
const start=async()=>{await click('[data-nav="modes"]');await click('[data-start="local"]');await p.locator(cell(0,65)).waitFor();await click(cell(0,65));await click(cell(1,57));};
try{
 await p.goto(webOrigin);await p.locator('#next-dialog input').fill('SecretProof');await click('#next-dialog button.primary');await p.locator('[data-nav="modes"]').waitFor();await click('[data-promo]');await p.locator('#promo-code').fill('10');await click('#promo-form button');
 await start();await place('smile',0,14);await place('smile',1,4);await place('smile',0,16);await place('smile',1,5);await place('arrow',0,15,0);await p.locator(cell(0,15)+'[data-combo="crossbow"]').waitFor();assert.equal(await p.locator(cell(0,14)).getAttribute('data-symbol'),'empty');await place('smile',1,1);
 const snapshot=()=>p.evaluate(async()=>{const {activeId}=await(await fetch('/api/web/v3/account/sessions')).json();return (await(await fetch('/api/web/v3/bootstrap',{headers:{'X-Symbols-Account':activeId}})).json()).match;});
 assert.equal((await snapshot()).board.kingHp[1],50);await p.screenshot({path:'artifacts/secret-crossbow.png'});await click('#leave-game');await click('#confirm-leave');await p.locator('[data-nav="modes"]').waitFor();
 await start();await place('laser',0,30,0);await place('smile',1,7);for(const [n,i] of [16,44,29,31].entries()){await place('electricity',0,i);if(n<3)await place('smile',1,8+n);}
 await p.locator(cell(0,30)+'[data-combo="mega"]').waitFor();const mega=await snapshot();for(const i of [16,44,29,31])assert.equal(mega.board.boards[0][i],null);await p.reload();await p.locator(cell(0,30)+'[data-combo="mega"]').waitFor();await p.screenshot({path:'artifacts/secret-mega.png'});await fs.writeFile('artifacts/secrets-report.json',JSON.stringify({passed:true,checks:['crossbow recipe via real placements','block pierced and king loses 50','mega cross consumes four shields','secret survives reload']}));console.log('Secret combo browser PASS');
}finally{await c.close();await browser.close();}
