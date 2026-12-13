import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createPool,one,transaction} from '../src/repositories/db.mjs';import {migrate} from '../scripts/migrate.mjs';import {seed} from '../scripts/seed.mjs';
import {register,authenticate,session} from '../src/services/accounts.mjs';import {command} from '../src/services/commands.mjs';import {snapshot} from '../src/services/sync.mjs';import {tick} from '../src/services/game.mjs';import {dueAt} from '../src/services/state.mjs';
const databaseUrl=process.env.TEST_DATABASE_URL;
test('one rated series keeps the same rival for five rounds',{skip:!databaseUrl,timeout:90000},async t=>{
 assert(['localhost','127.0.0.1'].includes(new URL(databaseUrl).hostname));
 const admin=createPool({databaseUrl}),name='symbols_series_'+randomUUID().replaceAll('-',''),url=new URL(databaseUrl);url.pathname='/'+name;await admin.query('CREATE DATABASE '+name);const pool=createPool({databaseUrl:url.href});let now=Date.now();
 const user=async nick=>{const s=await register(pool,nick);return {...s,...await authenticate(pool,s.token)};};
 const run=(u,k,b={},key=randomUUID())=>command(pool,u,k,b,key,now+=1000);
 const startPair=async()=>{const a=await user('SeriesA'),b=await user('SeriesB');await run(a,'start',{mode:'trial',small:true});await run(b,'start',{mode:'trial',small:true});return [a,b];};
 const tickAt=async(id,time)=>transaction(pool,async c=>{const row=await one(c,'SELECT * FROM arenas WHERE id=$1 FOR UPDATE',[id]);const random=Math.random;Math.random=()=>.99;try{return await tick(c,row,time);}finally{Math.random=random;}});
 const win=async(a,b)=>{
  let m=(await snapshot(pool,a.id)).match;assert.equal(m.status,'setup');await run(a,'action',{matchId:m.id,revision:m.revision,action:{type:'king',index:57}});
  m=(await snapshot(pool,a.id)).match;if(b)await run(b,'action',{matchId:m.id,revision:m.revision,action:{type:'king',index:57}});else await tickAt(m.id,now+=1000);
  m=(await snapshot(pool,a.id)).match;const column=m.board.boards[1].findIndex(p=>p?.type==='king')%14;
  await run(a,'action',{matchId:m.id,revision:m.revision,action:{type:'arrow',index:14+column,dir:0}});
  const row=await one(pool,'SELECT data FROM arenas WHERE id=$1',[m.id]);row.data.g.kingHp[1]=20;row.data.g.hp[1]=20;await pool.query('UPDATE arenas SET data=$2 WHERE id=$1',[m.id,row.data]);
  m=(await snapshot(pool,a.id)).match;if(b)await run(b,'action',{matchId:m.id,revision:m.revision,action:{type:'smile',index:(column+1)%14}});else await tickAt(m.id,now+=1000);
  m=(await snapshot(pool,a.id)).match;assert.equal(m.status,'done');assert.equal(m.result.won,true);return m;
 };
 try{
  await migrate(url.href);await seed(pool);
  await t.test('five rounds, a third queued player, concurrent readiness and cross-device continuation',async()=>{
   let [a,b]=await startPair();const initial=(await snapshot(pool,a.id)).match,id=initial.series.id,ids=[];const rival=b.id;
   for(let round=1;round<=5;round++){
    const m=await win(a,b);ids.push(m.id);assert.equal(m.series.id,id);assert.equal(m.series.round,round);assert.equal(m.players[1].id,rival);assert.equal(m.series.score[0],round);
    if(round===5){assert(m.series.closed);break;}
    if(round===1){const stranger=await user('Unrelated');await run(stranger,'start',{mode:'trial',small:true});const key=randomUUID(),ready=await run(a,'start',{mode:'trial',small:true},key),before=await snapshot(pool,a.id);assert.equal(ready.matchId,m.id);assert.deepEqual(before.match.series.ready,[a.id]);assert.deepEqual(await run(a,'start',{mode:'trial',small:true},key),ready);assert.equal((await snapshot(pool,a.id)).profile.xp,before.profile.xp);await run(b,'start',{mode:'trial',small:true});const strangerMatch=(await snapshot(pool,stranger.id)).match;assert.equal(strangerMatch.status,'waiting');await run(stranger,'leave',{matchId:strangerMatch.id,revision:strangerMatch.revision});}
    else await Promise.all([run(a,'start',{mode:'trial',small:true}),run(b,'start',{mode:'trial',small:false})]);
    const next=(await snapshot(pool,a.id)).match;assert.equal(next.status,'setup');assert.notEqual(next.id,m.id);assert.equal(next.series.round,round+1);assert.deepEqual(next.players.map(p=>p.id),[a.id,b.id]);assert.deepEqual(next.size,[10,14]);
    if(round===2){const v=await one(pool,'SELECT data FROM vaults WHERE profile_id=$1',[a.id]);v.data.xp=5000;await pool.query('UPDATE vaults SET data=$2 WHERE profile_id=$1',[a.id,v.data]);}
    if(round===3){const another=await session(pool,a.id);a={...another,...await authenticate(pool,another.token)};assert.equal((await snapshot(pool,a.id)).match.series.id,id);}
   }
   assert.equal(new Set(ids).size,5);assert.equal((await one(pool,"SELECT count(*) n FROM arenas WHERE data->'series'->>'id'=$1",[id])).n,'5');assert((await snapshot(pool,a.id)).profile.rank);assert.equal((await one(pool,'SELECT count(*) n FROM player_results WHERE owner=$1',[a.id])).n,'5');
   const next=await run(a,'start',{mode:'trial',small:true});assert(!ids.includes(next.matchId));const queued=(await snapshot(pool,a.id)).match;assert.equal(queued.status,'waiting');await run(a,'leave',{matchId:queued.id,revision:queued.revision});
  });
  await t.test('the initial fallback bot stays the same across rounds',async()=>{
   const a=await user('BotSeries');const first=await run(a,'start',{mode:'trial',small:true});await tickAt(first.matchId,now+=11000);const initial=(await snapshot(pool,a.id)).match;assert(initial.players[1].bot);const botId=initial.players[1].id;await win(a);await run(a,'start',{mode:'trial',small:true});const next=(await snapshot(pool,a.id)).match;assert.equal(next.series.round,2);assert.equal(next.series.id,initial.series.id);assert.equal(next.players[1].id,botId);await run(a,'leave',{matchId:next.id,revision:next.revision});
  });
  await t.test('leaving between rounds closes the series without paying again',async()=>{
   const [a,b]=await startPair();await win(a,b);await run(a,'start',{mode:'trial',small:true});const before=await snapshot(pool,a.id),m=(await snapshot(pool,b.id)).match;await run(b,'leave',{matchId:m.id,revision:m.revision});const after=await snapshot(pool,a.id);assert(after.match.series.closed);assert.equal(after.profile.xp,before.profile.xp);assert.equal(after.profile.balanceCents,before.profile.balanceCents);
  });
  await t.test('intermission expires without starting a replacement match or awarding twice',async()=>{
   const [a,b]=await startPair(),m=await win(a,b);await run(a,'start',{mode:'trial',small:true});const before=await snapshot(pool,a.id);await tickAt(m.id,m.series.deadline+1);const after=await snapshot(pool,a.id);assert(after.match.series.closed);assert.equal(after.match.id,m.id);assert.equal(after.profile.xp,before.profile.xp);assert.equal(after.profile.balanceCents,before.profile.balanceCents);assert.equal(dueAt((await one(pool,'SELECT data FROM arenas WHERE id=$1',[m.id])).data),null);
  });
  await t.test('a forfeit ends the series and cannot count as a fast rated win',async()=>{
   const [a,b]=await startPair(),m=(await snapshot(pool,a.id)).match;await run(b,'leave',{matchId:m.id,revision:m.revision});const s=await snapshot(pool,a.id);assert(s.match.series.closed);assert.equal(s.match.result.xp,0);assert.equal(s.match.result.rank,null);assert.equal(s.match.result.bucks,0);
  });
 }finally{await pool.end();await admin.query('DROP DATABASE '+name+' WITH (FORCE)');await admin.end();}
});
