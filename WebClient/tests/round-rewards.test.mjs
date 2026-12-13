import test from 'node:test';import assert from 'node:assert/strict';
import {pendingRoundReward,acknowledgeRound} from '../src/round-rewards.mjs';
test('unfinished result choice returns after reload; an explicit menu choice stays dismissed',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},game={id:'round-one',status:'done',results:{alice:{won:true}}};
 assert(pendingRoundReward('alice',game,storage));assert(pendingRoundReward('alice',structuredClone(game),storage));
 acknowledgeRound('alice',game,storage);assert(!pendingRoundReward('alice',structuredClone(game),storage));
 assert(pendingRoundReward('alice',{...game,id:'round-two'},storage));assert(!pendingRoundReward('bob',game,storage));assert(!pendingRoundReward('alice',{...game,status:'play'},storage));
});
test('unavailable result storage does not prevent showing choices',()=>{const storage={getItem:()=>{throw Error('offline');},setItem:()=>{throw Error('offline');}},game={id:'one',status:'done',results:{alice:{won:true}}};assert(pendingRoundReward('alice',game,storage));assert.doesNotThrow(()=>acknowledgeRound('alice',game,storage));});

test('an open rated series restores continuation even after the detailed result was dismissed',()=>{const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},game={id:'rated-one',status:'done',results:{alice:{won:true}},series:{closed:false}};acknowledgeRound('alice',game,storage);assert(pendingRoundReward('alice',game,storage));assert(!pendingRoundReward('alice',{...game,series:{closed:true}},storage));});
