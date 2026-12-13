import {finish} from '../src/domain/rewards.mjs';
import {freshVault} from '../src/domain/economy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {trialResult} from '../src/domain/progression.mjs';
test('five wins up to five seconds reach the penultimate rank',()=>{
 const d={rank:null,rankProgress:0,trialRun:[]};
 for(let i=0;i<4;i++){trialResult(d,true,0,5000);assert.equal(d.rank,null);}
 trialResult(d,true,0,5000);assert.equal(d.rank.index,17);
});
test('five wins up to ten seconds advance two ranks; slower wins advance one',()=>{
 for(const [elapsed,expected] of [[10000,1],[10001,0]]){
  const d={rank:null,rankProgress:0,trialRun:[]};for(let i=0;i<5;i++)trialResult(d,true,0,elapsed);assert.equal(d.rank.index,expected);
 }
});
test('maximum rank stays unlocked and result remains repeatable without rank overflow',()=>{
 const d={rank:{index:18,name:'Maximum'},rankProgress:0,trialRun:[]};
 for(let i=0;i<100;i++){trialResult(d,i%2===0,10,20000);assert.equal(d.rank.index,18);assert.equal(d.rankProgress,100);}
});

test('five fast opponent forfeits do not advance rank or grant daily rewards',()=>{const d=freshVault('test');for(let i=0;i<5;i++){const s={id:'forfeit-'+i,mode:'trial',level:0,started:1000,players:[{id:'u',nick:'test'},{id:'bot',nick:'bot',bot:true}],g:{winner:0},damage:[0,0],blocks:[0,0]};finish(s,[{profile_id:'u',d}],2000,'leave');assert.equal(s.results.u.rank,null);}assert.equal(d.rank??null,null);assert.deepEqual(d.trialRun??[],[]);assert.equal(d.balanceCents,100);assert.equal(d.xp,0);assert.equal(d.dailyState,undefined);});
