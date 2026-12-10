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
