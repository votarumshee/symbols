import test from 'node:test';import assert from 'node:assert/strict';
import {formSecrets} from '../src/domain/secret-combos.mjs';import {createGame,shot,boosts,action} from '../src/domain/engine.mjs';import {startArena,arenaAction} from '../src/domain/arena-engine.mjs';
const piece=(type,seat=0,dir=0)=>({type,seat,dir});
test('horizontal blocks form an owned crossbow in any direction, never across row edges',()=>{
 for(let dir=0;dir<8;dir++){const g=createGame(10,14);g.boards[0][15]=piece('arrow',0,dir);g.boards[0][14]=piece('smile');g.boards[0][16]=piece('smile');assert.equal(formSecrets(g,0)[0].combo,'crossbow');assert.equal(g.boards[0][15].dir,dir);assert.equal(g.boards[0][14],null);assert.equal(g.pending.length,1);assert.deepEqual(formSecrets(g,0),[]);}
 const g=createGame(10,14);g.boards[0][14]=piece('arrow');g.boards[0][13]=piece('smile');g.boards[0][15]=piece('smile');assert.deepEqual(formSecrets(g,0),[]);g.boards[0][15]=piece('arrow');g.boards[0][14]=piece('smile',2);g.boards[0][16]=piece('smile');assert.deepEqual(formSecrets(g,0),[]);
});
test('crossbow pierces an ordinary block and deals fifty king damage',()=>{
 const g=createGame(10,14);g.boards[0][15]={...piece('arrow'),combo:'crossbow'};g.boards[1][1]=piece('smile',1);g.boards[1][15]=piece('king',1);const before=structuredClone(g);assert.equal(shot(g,{player:0,index:15}).hits[1],50);assert.deepEqual(g,before);shot(g,{player:0,index:15},true);assert.equal(g.hp[1],50);assert.equal(g.boards[1][1],null);
});
test('electric cross transforms the laser into three sequential ordinary laser shots',()=>{
 const g=createGame(10,14);g.hp[1]=500;g.maxHp[1]=500;g.boards[0][30]=piece('laser');for(const i of [16,44,29,31])g.boards[0][i]=piece('electricity');assert.equal(formSecrets(g,0)[0].combo,'mega');for(const i of [16,44,29,31])assert.equal(g.boards[0][i],null);
 // Preserve a boosted target's 500 HP through the ordinary health recomputation.
 g.boards[1][2]=piece('king',1);g.multi=true;g.kingHp=[100,500];g.kingMax=[100,500];g.kingBase=[100,500];
 const before=structuredClone(g);assert.equal(shot(g,{player:0,index:30}).hits[1],300);assert.deepEqual(g,before);shot(g,{player:0,index:30},true);assert.equal(g.kingHp[1],200);
});
test('teammate may erase a spent shot but cannot move or erase an active ally piece',()=>{
 const s={size:[10,14],players:Array.from({length:4},(_,i)=>({id:String(i),inventory:{},upgrades:{}}))};startArena(s,0);for(let i=0;i<4;i++)arenaAction(s,{type:'king',index:56+Math.floor(i/2)},i,1);
 s.actor=2;s.g.boards[0][15]={...piece('arrow'),spent:true};arenaAction(s,{type:'erase',index:15},2,2);assert.equal(s.g.boards[0][15],null);
 s.g.boards[0][15]=piece('arrow');assert.throws(()=>arenaAction(s,{type:'erase',index:15},2,3));assert.throws(()=>arenaAction(s,{type:'teleport',source:15,index:16,dir:0},2,3));
 s.g.kingHp[0]=0;arenaAction(s,{type:'erase',index:15},2,4);assert.equal(s.g.boards[0][15],null);
});
test('eliminated players cannot fire, boost or block surviving players',()=>{
 const g=createGame(10,14);g.multi=true;g.kingHp=[0,100,100,100];g.kingBase=[100,100,100,100];g.kingMax=[100,100,100,100];g.boards[0][15]=piece('arrow');g.boards[0][29]=piece('point');assert.equal(boosts(g,0,15),0);assert.equal(shot(g,{player:0,index:15}).damage,0);assert.deepEqual(formSecrets(g,0),[]);g.kingHp[1]=0;g.boards[0][15]={...piece('arrow',2),combo:'crossbow'};g.boards[1][1]=piece('electricity',1);g.boards[1][15]=piece('king',3);assert.equal(shot(g,{player:0,index:15}).hits[1],50);
});

test('teleport preserves an existing secret and rearms its shot',()=>{const g=createGame(10,14);g.setup=2;g.boards[0][15]={...piece('arrow'),combo:'crossbow',spent:true};action(g,{type:'teleport',source:15,index:16,dir:1});assert.equal(g.boards[0][15],null);assert.equal(g.boards[0][16].combo,'crossbow');assert.equal(g.boards[0][16].dir,1);assert.equal(g.pending[0].index,16);});
