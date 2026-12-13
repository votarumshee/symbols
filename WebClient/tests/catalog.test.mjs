import test from 'node:test';
import assert from 'node:assert/strict';
import * as webCases from '../src/cases.mjs';
import * as serverCases from '../../Server/src/domain/cases.mjs';
import {TYPES as webTypes} from '../src/engine.mjs';
import {TYPES as serverTypes} from '../../Server/src/domain/engine.mjs';
import {BASE as webBase,PRICES as webPrices} from '../src/economy.mjs';
import {BASE as serverBase,PRICES as serverPrices} from '../../Server/src/domain/economy.mjs';
import * as webUpgrades from '../src/upgrades.mjs';
import * as serverUpgrades from '../../Server/src/domain/upgrades.mjs';
test('displayed original stock limits and prices match v3 content',()=>{assert.deepEqual(webTypes,serverTypes);assert.deepEqual(webBase,serverBase);assert.deepEqual(webPrices,serverPrices);});
test('case odds and prices match server-authoritative catalog',()=>{assert.equal(webCases.CASES.length,serverCases.CASES.length);for(const c of webCases.CASES){const server=serverCases.CASES.find(s=>s.id===c.id);assert.deepEqual(c.drops,server.drops);assert.equal(webCases.casePrice(c),serverCases.casePrice(server));}});
test('upgrade pricing and limits match server at every legal level',()=>{for(const symbol of ['king',...Object.keys(webTypes)])for(let level=0;level<=(symbol==='king'||Number.isFinite(webTypes[symbol]?.stock)?30:0);level++){const p={upgrades:{[symbol]:level},balanceCents:999999};assert.deepEqual(webUpgrades.upgradeInfo(p,symbol),serverUpgrades.upgradeInfo(p,symbol));}});

 test('animal avatars share the server catalog and expose thirty free choices',async()=>{
 const web=await import('../src/avatars.mjs'),server=await import('../../Server/src/domain/avatars.mjs');
 assert.deepEqual(web.AVATARS,server.AVATARS);assert.equal(web.FREE_AVATARS.length,30);
 assert.equal(new Set(web.AVATARS.map(a=>a[0])).size,32);
 for(const [id,,name] of web.FREE_AVATARS){assert(web.validAvatar(id));assert(web.avatar(id).includes(name));const svg=await(await import('node:fs/promises')).readFile(new URL('../src/avatar-'+id+'.svg',import.meta.url),'utf8');assert(svg.includes('<svg'));assert(!/<script|<foreignObject|<text\b/i.test(svg));assert(web.avatar(id).includes('avatar-'+id+'.svg'));}
 assert(!web.validAvatar('unknown'));
 });
