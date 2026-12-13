import test from 'node:test';import assert from 'node:assert/strict';
import {dailyView,dailyFinish,gameDay,spinWheel,wheelPrizes} from '../src/domain/daily.mjs';
import {freshVault} from '../src/domain/economy.mjs';
test('daily wheel checks explicit price and resets at Moscow midnight',()=>{
 const d=freshVault('test'),now=Date.parse('2026-12-13T20:59:59Z');
 assert.equal(gameDay(now),'2026-12-13');assert.equal(gameDay(now+1000),'2026-12-14');
 for(const [index,prize] of wheelPrizes.entries()){const v=freshVault('test');assert.equal(spinWheel(v,true,now,index).prize,prize);assert.equal(v.balanceCents,100+prize*100);}
 spinWheel(d,true,now,5);const before=structuredClone(d);assert.throws(()=>spinWheel(d,true,now,0));assert.deepEqual(d,before);
 spinWheel(d,false,now,0);assert.equal(d.balanceCents,3100);spinWheel(d,true,now+1000,0);assert.equal(d.balanceCents,3600);
 const poor=freshVault('test');poor.wheel={freeDay:gameDay(now)};assert.throws(()=>spinWheel(poor,false,now,0));assert.equal(poor.balanceCents,100);
});
test('daily tasks rotate, pay only once per day and preserve lifetime data',()=>{
 const d=freshVault('test'),now=Date.parse('2026-12-13T10:00:00Z');let earned=0;
 for(let i=0;i<5;i++)earned+=dailyFinish(d,{won:true,damage:0,blocks:3},now);
 const view=dailyView(d,now);assert.equal(view.tasks.length,3);assert(view.tasks.every(t=>t.paid));assert.equal(earned,view.tasks.reduce((n,t)=>n+t.rubies,0));
 assert.equal(dailyFinish(d,{won:true,damage:0,blocks:3},now),0);assert(dailyView(d,now+86400000).tasks.every(t=>!t.paid&&t.progress===0));
 assert.notDeepEqual(dailyView(d,now+86400000).tasks.map(t=>t.id),view.tasks.map(t=>t.id));
});
