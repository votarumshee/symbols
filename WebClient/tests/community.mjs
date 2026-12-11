import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {browserOptions,webOrigin} from './environment.mjs';
const browser=await chromium.launch(browserOptions),contexts=[],errors=[];
const create=async()=>{const c=await browser.newContext({viewport:{width:411,height:850}});contexts.push(c);const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));await p.goto(webOrigin);return p;};
const click=async(p,s)=>{await p.waitForFunction(()=>document.querySelector('#app').dataset.busy!=='true');await p.locator(s).first().click();};
const register=async nick=>{const p=await create();await p.locator('#next-dialog input').fill(nick);await click(p,'#next-dialog button.primary');await p.locator('[data-nav="modes"]').waitFor();return p;};
const publicId=async p=>(await p.locator('.player-public-id').innerText()).match(/[1-9][0-9]{8}/)[0];
const code=async email=>{for(let i=0;i<50;i++){const m=JSON.parse(await fs.readFile(process.env.SYMBOLS_E2E_MAILBOX,'utf8'));if(m.email===email)return m.code;await new Promise(r=>setTimeout(r,100));}throw Error('Synthetic mail not delivered');};
try{
 const a=await register('CommunityAlice'),b=await register('CommunityBoris'),aid=await publicId(a),bid=await publicId(b);assert.notEqual(aid,bid);
 await click(a,'[data-profile]');await click(a,'#email-account');await a.locator('#account-email').fill('community-alice@example.test');await click(a,'#email-form button.primary');await a.locator('#email-code').fill(await code('community-alice@example.test'));await click(a,'#email-form button.primary');await a.locator('#next-dialog').waitFor({state:'hidden'});
 await click(a,'#friends-launcher');await a.locator('#friend-id').fill(bid);await click(a,'#friend-search button');await click(a,'#request-friend');await a.locator('#player-status').filter({hasText:'Заявка отправлена'}).waitFor();await click(a,'#next-dialog [data-close]');
 await click(b,'#friends-launcher');await click(b,'[data-friends-tab="requests"]');await click(b,'[data-friend-accept]');await click(b,'[data-friends-tab="friends"]');await click(b,'[data-chat]');
 await click(a,'#friends-refresh');await a.locator('[data-chat]').waitFor();
 // A tap during a delayed background refresh must run after it, never disappear.
 let release,entered;const gate=new Promise(r=>release=r),arrived=new Promise(r=>entered=r);
 const delayed=async route=>{entered();await gate;await route.continue();};await a.route('**/api/web/v3/community',delayed);
 await click(a,'#friends-refresh');await arrived;await click(a,'[data-chat]');release();await a.locator('#friend-message').waitFor();await a.unroute('**/api/web/v3/community',delayed);
 await a.setViewportSize({width:390,height:650});assert(await a.locator('#community-panel').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&e.scrollHeight<=e.clientHeight+1;}));await a.screenshot({path:'artifacts/friends-compact.png'});await a.locator('#friend-message').fill('<img src=x onerror=alert(1)> Привет!');await click(a,'#friend-message-form button');await b.locator('.friend-chat').getByText('<img src=x onerror=alert(1)> Привет!',{exact:true}).waitFor();assert.equal(await b.locator('.friend-chat img').count(),0);
 await b.locator('#friend-message').fill('Привет, друг!');await click(b,'#friend-message-form button');await a.locator('.friend-chat').getByText('Привет, друг!',{exact:true}).waitFor();
 console.log('Community chat passed');await click(a,'#invite-friend');await a.getByText('Комната для друга',{exact:true}).waitFor();await click(b,'#friends-back');await b.locator('[data-invite-accept]').waitFor();await click(b,'[data-invite-accept]');await b.locator('#app .game').waitFor();
 assert.equal(await a.locator('[data-player-public="'+bid+'"]').count(),1);await click(a,'[data-player-public="'+bid+'"]');await a.locator('#report-peer').waitFor();await click(a,'#next-dialog [data-close]');
 await click(a,'#send-reaction');assert.equal(await a.locator('[data-reaction]').count(),4);await click(a,'[data-reaction="happy"]');await b.locator('.reaction-toast').filter({hasText:'CommunityAlice'}).waitFor();
 console.log('Community lobby and reactions passed');await fs.writeFile(process.env.SYMBOLS_E2E_MAILBOX,'{}');const c=await create();await click(c,'#name-email-login');await c.locator('#account-email').fill('community-alice@example.test');await click(c,'#email-form button.primary');await c.locator('#email-code').fill(await code('community-alice@example.test'));await click(c,'#email-form button.primary');await c.locator('#app .game').waitFor();assert.equal(await c.evaluate(async()=>{const {activeId}=await(await fetch('/api/web/v3/account/sessions')).json();return (await(await fetch('/api/web/v3/bootstrap',{headers:{'X-Symbols-Account':activeId}})).json()).profile.publicId;}),aid);
 const stillActive=await a.evaluate(async()=>{const {activeId}=await(await fetch('/api/web/v3/account/sessions')).json();return (await fetch('/api/web/v3/bootstrap',{headers:{'X-Symbols-Account':activeId}})).status;});assert.equal(stillActive,200);
 await a.screenshot({path:'artifacts/community-game.png'});assert.deepEqual(errors,[]);await fs.writeFile('artifacts/community-report.json',JSON.stringify({passed:true,checks:['nine-digit IDs','email binding and cross-device same-account login','friend requests by ID','escaped private chat','real lobby invite/join','clickable human nickname/report','four reactions delivered','existing session preserved'],errors},null,2));
 console.log('Community browser flows passed');
}catch(e){for(let i=0;i<contexts.length;i++){const p=contexts[i].pages()[0];await p.screenshot({path:'artifacts/community-failure-'+i+'.png',timeout:5000}).catch(()=>{});console.error((await p.locator('body').innerText()).slice(-1800));}throw e;}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();}
