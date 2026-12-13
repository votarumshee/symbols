import test from 'node:test';import assert from 'node:assert/strict';
import {upgradePrices,upgradeInfo,maxUpgrade} from '../src/domain/upgrades.mjs';import {freshVault} from '../src/domain/economy.mjs';import {cosmetic} from '../src/domain/cosmetics.mjs';import {member} from '../src/domain/rewards.mjs';
test('requested maximum totals keep original caps and first upgrade price',()=>{
 const totals={teleport:7000,angry:3000,powerful:10000,inspect:5000,tank:11000,feedback:8000,circle:5000,laser:9000,electricity:8000,sword:15000,arrowx2:5000,king:20000};
 for(const [symbol,total] of Object.entries(totals)){const p=freshVault('test');p.balanceCents=100000000;p.inventory[symbol]=100;const prices=upgradePrices(symbol);assert.equal(prices[0],50);assert.equal(prices.reduce((a,b)=>a+b,0),total);assert.equal(maxUpgrade(p,symbol).cost,total*100);assert.equal(prices.length,symbol==='king'?15:12);}
 assert.equal(upgradeInfo({upgrades:{teleport:12}},'teleport').value,22);assert.equal(upgradeInfo({upgrades:{king:15}},'king').value,250);assert.equal(upgradeInfo({},'point').unlimited,true);
});
test('king colors cost exactly five rubies once and other skins remain retired',()=>{
 const d=freshVault('test');assert.throws(()=>cosmetic(d,'skin',{symbol:'king',skin:'red'}));assert.throws(()=>cosmetic(d,'buy-skin',{symbol:'king',skin:'red'}));d.balanceCents=2000;
 cosmetic(d,'buy-skin',{symbol:'king',skin:'red',price:0});assert.equal(d.balanceCents,1500);cosmetic(d,'buy-skin',{symbol:'king',skin:'red'});assert.equal(d.balanceCents,1500);
 cosmetic(d,'buy-skin',{symbol:'king',skin:'blue'});assert.equal(d.balanceCents,1000);assert.deepEqual(d.ownedKingSkins,['red','blue']);cosmetic(d,'skin',{symbol:'king',skin:'classic'});assert.equal(d.kingSkin,'classic');assert.throws(()=>cosmetic(d,'buy-skin',{symbol:'arrow',skin:'red'}));assert.throws(()=>cosmetic(d,'skin',{symbol:'king',skin:'unknown'}));assert.equal(member({profile_id:'x',d}).kingSkin,'classic');
});

test('maximum upgrade is all-or-nothing at the displayed total',()=>{const d=freshVault('test');d.inventory.teleport=1;d.balanceCents=699999;assert.throws(()=>cosmetic(d,'upgrade',{symbol:'teleport',level:0,max:true}));assert.equal(d.upgrades?.teleport??0,0);assert.equal(d.balanceCents,699999);d.balanceCents=700000;cosmetic(d,'upgrade',{symbol:'teleport',level:0,max:true});assert.equal(d.upgrades.teleport,12);assert.equal(d.balanceCents,0);});
