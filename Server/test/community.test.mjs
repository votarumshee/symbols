import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createPool,one} from '../src/repositories/db.mjs';
import {migrate} from '../scripts/migrate.mjs';
import {seed} from '../scripts/seed.mjs';
import {buildApp} from '../src/app.mjs';
import {register,authenticate} from '../src/services/accounts.mjs';
import {command} from '../src/services/commands.mjs';
import {snapshot} from '../src/services/sync.mjs';
import {communityView,messages,reactions} from '../src/services/community.mjs';
import {createEmailAuth} from '../src/services/email-auth.mjs';
import {leaderboard} from '../src/services/leaderboard.mjs';

const databaseUrl=process.env.TEST_DATABASE_URL;
test('community and email persist across sessions with authorization and replay protection',{skip:!databaseUrl,timeout:120000},async t=>{
 assert.ok(['127.0.0.1','localhost'].includes(new URL(databaseUrl).hostname));
 const name='symbols_community_'+randomUUID().replaceAll('-',''),admin=createPool({databaseUrl}),url=new URL(databaseUrl);url.pathname='/'+name;
 await admin.query('CREATE DATABASE '+name);const pool=createPool({databaseUrl:url.href}),mail=[];
 const cfg={databaseUrl:url.href,webOrigin:'https://symbols.example.test',log:false,scheduler:false,mailCodeSecret:'test-only-secret-not-for-deploy-123456789'};
 const send=async message=>{mail.push(message);};let app;
 const user=async nick=>{const r=await register(pool,nick);return {...r,...await authenticate(pool,r.token)};};
 const run=(u,k,b={},key=randomUUID())=>command(pool,u,k,b,key);
 const post=(u,path,payload)=>app.inject({method:'POST',url:'/api/v3/'+path,headers:{...(u?{authorization:'Bearer '+u.token}:{}),'idempotency-key':randomUUID()},payload});
 const value=r=>{assert.equal(r.statusCode,200,r.body);return r.json();};
 const bind=async(u,email)=>{const r=value(await post(u,'account/email/bind/request',{email}));const sent=mail.find(m=>m.challengeId===r.challengeId);assert.ok(sent);value(await post(u,'account/email/bind/verify',{challengeId:r.challengeId,code:sent.code}));return r;};
 try{
  await migrate(url.href);await seed(pool);app=await buildApp(cfg,{pool,mailSender:send});
  const a=await user('Алиса'),b=await user('Борис'),stranger=await user('Незнакомец');
  const pub=async u=>(await snapshot(pool,u.id)).profile.publicId;
  await t.test('random public IDs are unique, persistent and distinct from account credentials',async()=>{
   const ids=await Promise.all([a,b,stranger].map(pub));assert.equal(new Set(ids).size,3);for(const id of ids)assert.match(id,/^[1-9][0-9]{8}$/);
   assert.equal(await pub(a),(await snapshot(pool,a.id)).profile.publicId);
   assert.equal((await post(null,'account/recover',{code:ids[0]})).statusCode,401);
  });
  await t.test('all thirty free animal avatars persist and paid avatars remain protected',async()=>{
   const {AVATARS}=await import('../src/domain/avatars.mjs');
   const free=AVATARS.filter(([id])=>!['thunderlion','firec'].includes(id));assert.equal(free.length,30);
   const balance=(await snapshot(pool,a.id)).profile.balanceCents;
   for(const [avatar] of free){await run(a,'avatar',{avatar});assert.equal((await snapshot(pool,a.id)).profile.avatar,avatar);}
   assert.equal((await snapshot(pool,a.id)).profile.balanceCents,balance);
   for(const avatar of ['unknown','thunderlion','firec'])await assert.rejects(run(a,'avatar',{avatar}));
  });
  await t.test('wheel free race and replay credit exactly once',async()=>{
   await pool.query("UPDATE vaults SET data=jsonb_set(data,'{balanceCents}','10000'),balance_cents=10000 WHERE profile_id=$1",[a.id]);
   const before=BigInt((await snapshot(pool,a.id)).profile.balanceCents),key=randomUUID();
   const attempts=await Promise.allSettled([run(a,'wheel',{free:true},key),run(a,'wheel',{free:true},key),run(a,'wheel',{free:true})]);
   const success=attempts.filter(r=>r.status==='fulfilled');assert(success.length>=1);
   const rows=await pool.query("SELECT result FROM commands WHERE owner=$1 AND kind='wheel'",[a.id]);assert.equal(rows.rowCount,1);
   const prize=rows.rows[0].result.prize;assert.equal(BigInt((await snapshot(pool,a.id)).profile.balanceCents),before+BigInt(prize*100));
   const replay=await run(a,'wheel',{free:true},rows.rows[0].result.commandId);assert.equal(replay.prize,prize);
   const paid=await run(a,'wheel',{free:false});assert.equal(BigInt((await snapshot(pool,a.id)).profile.balanceCents),before+BigInt(prize*100)-2500n+BigInt(paid.prize*100));
  });
  await t.test('request direction, acceptance, cancellation and friendships survive restart',async()=>{
   const key=randomUUID(),r=await run(a,'friend-request',{publicId:await pub(b)},key);assert.deepEqual(await run(a,'friend-request',{publicId:await pub(b)},key),r);
   assert.equal((await communityView(pool,b.id)).incoming.length,1);assert.equal((await communityView(pool,a.id)).outgoing.length,1);
   await assert.rejects(run(stranger,'friend-answer',{target:a.id,accept:true}));
   await run(b,'friend-answer',{target:a.id,accept:true});assert.equal((await communityView(pool,a.id)).friends[0].id,b.id);
   await run(a,'friend-request',{publicId:await pub(stranger)});await run(a,'friend-remove',{target:stranger.id});assert.equal((await communityView(pool,stranger.id)).incoming.length,0);
   await app.close();app=await buildApp(cfg,{pool,mailSender:send});assert.equal((await communityView(pool,a.id)).friends[0].id,b.id);
  });
  await t.test('private chat has durable pagination and idempotent writes; strangers cannot read',async()=>{
   const key=randomUUID(),msg=await run(a,'friend-message',{target:b.id,text:'Привет <script>!</script>'},key);assert.deepEqual(await run(a,'friend-message',{target:b.id,text:'Привет <script>!</script>'},key),msg);
   assert.equal((await messages(pool,b.id,a.id)).messages[0].body,'Привет <script>!</script>');
   await assert.rejects(messages(pool,stranger.id,a.id));await assert.rejects(run(stranger,'friend-message',{target:a.id,text:'Недоступно'}));
   for(let i=0;i<55;i++)await pool.query('INSERT INTO friend_messages(sender,recipient,body) VALUES($1,$2,$3)',[a.id,b.id,'Строка '+i]);
   const page=await messages(pool,b.id,a.id),older=await messages(pool,b.id,a.id,page.nextBefore);assert.equal(page.messages.length,50);assert.equal(older.messages.length,6);
  });
  let room;
  await t.test('friend lobby invites join the real private room and preserve match ownership',async()=>{
   room=await run(a,'lobby-invite',{target:b.id,small:true});const list=await communityView(pool,b.id);assert.equal(list.invites[0].id,room.inviteId);
   await assert.rejects(run(stranger,'invite-answer',{id:room.inviteId,accept:true}));
   const accepted=await run(b,'invite-answer',{id:room.inviteId,accept:true});assert.equal(accepted.matchId,room.matchId);
   const game=(await snapshot(pool,b.id)).match;assert.equal(game.status,'setup');assert.ok(game.players.every(p=>p.publicId));
   const key=randomUUID(),reaction=await run(a,'react',{matchId:room.matchId,emoji:'happy'},key);assert.deepEqual(await run(a,'react',{matchId:room.matchId,emoji:'happy'},key),reaction);
   assert.equal((await reactions(pool,b.id,room.matchId)).reactions[0].emoji,'happy');await assert.rejects(run(stranger,'react',{matchId:room.matchId,emoji:'angry'}));await assert.rejects(reactions(pool,stranger.id,room.matchId));
   await assert.rejects(run(a,'react',{matchId:room.matchId,emoji:'cry'}));
   await run(b,'leave',{matchId:game.id,revision:game.revision});
   assert.equal((await one(pool,'SELECT count(*) n FROM player_results WHERE owner=$1 AND match_id=$2',[a.id,game.id])).n,'1');
  });
  await t.test('blocking removes friendship, invitations and access to chat or reactions',async()=>{
   await run(b,'block',{target:a.id});assert.equal((await communityView(pool,b.id)).friends.length,0);await assert.rejects(messages(pool,b.id,a.id));
   assert.equal((await reactions(pool,b.id,room.matchId)).reactions.length,0);
   await assert.rejects(run(a,'friend-request',{publicId:await pub(b)}));await run(b,'unblock',{target:a.id});assert.equal((await communityView(pool,b.id)).friends.length,0);
  });
  await t.test('retired skins are hidden and rejected while upgrades remain available',async()=>{
   await run(a,'promo',{code:'100'});await run(a,'promo',{code:'10'});await run(a,'upgrade',{symbol:'king',level:0});
   await assert.rejects(run(a,'buy-skin',{symbol:'sword',skin:'frost'}));await assert.rejects(run(a,'sell',{symbol:'sword',skin:'frost',price:'4'}));
   const p=(await snapshot(pool,a.id)).profile;assert.deepEqual(p.skins,{});assert.deepEqual(p.ownedSkins,{});assert.equal(p.upgrades.king,1);
  });
  await t.test('leaderboard orders rank then experience and always returns your own position',async()=>{
   await pool.query("UPDATE vaults SET data=jsonb_set(jsonb_set(data,'{rank}','{\"index\":18,\"name\":\"Высшее\"}'),'{xp}','99999') WHERE profile_id=$1",[a.id]);
   const board=await leaderboard(pool,b.id);assert.equal(board.players[0].id,a.id);assert.equal(board.self.id,b.id);assert.equal(board.players[0].xp,99999);
  });
  await t.test('email binding requires current session and exact one-time code with five-attempt limit',async()=>{
   const req=value(await post(a,'account/email/bind/request',{email:'Alice@example.com'}));const sent=mail.find(m=>m.challengeId===req.challengeId);assert.equal(sent.email,'alice@example.com');
   assert.equal((await post(b,'account/email/bind/verify',{challengeId:req.challengeId,code:sent.code})).statusCode,400);
   const wrong=sent.code==='000000'?'111111':'000000';for(let i=0;i<5;i++)assert.equal((await post(a,'account/email/bind/verify',{challengeId:req.challengeId,code:wrong})).statusCode,400);
   assert.equal((await post(a,'account/email/bind/verify',{challengeId:req.challengeId,code:sent.code})).statusCode,400);await authenticate(pool,a.token);
   await bind(a,'alice@example.com');assert.equal((await snapshot(pool,a.id)).profile.email,'alice@example.com');
   const lookup=await app.inject({url:'/api/v3/players/'+await pub(a),headers:{authorization:'Bearer '+b.token}});assert.equal(lookup.statusCode,200);assert.ok(!lookup.body.includes('alice@example.com'));
   const stored=await one(pool,'SELECT code_hash FROM email_challenges WHERE id=$1',[req.challengeId]);assert.notEqual(stored.code_hash,sent.code);assert.equal(stored.code_hash.length,64);
  });
  await t.test('email login keeps existing device sessions and restores the same progress after restart',async()=>{
   const r=value(await post(null,'account/email/request',{email:'alice@example.com'})),sent=mail.find(m=>m.challengeId===r.challengeId);
   await app.close();app=await buildApp(cfg,{pool,mailSender:send});
   const results=await Promise.all([post(null,'account/email/verify',{challengeId:r.challengeId,code:sent.code}),post(null,'account/email/verify',{challengeId:r.challengeId,code:sent.code})]);
   assert.deepEqual(results.map(r=>r.statusCode).sort(),[200,400]);const session=results.find(r=>r.statusCode===200).json();assert.equal(session.id,a.id);await authenticate(pool,a.token);await authenticate(pool,session.token);
   assert.equal((await snapshot(pool,session.id)).profile.upgrades.king,1);assert.equal((await snapshot(pool,session.id)).profile.publicId,await pub(a));
  });
  await t.test('browser email login attaches secure cookie without exposing a bearer',async()=>{
   const r=value(await post(null,'account/email/request',{email:'alice@example.com'})),sent=mail.find(m=>m.challengeId===r.challengeId);
   const response=await app.inject({method:'POST',url:'/api/web/v3/account/email/verify',headers:{origin:cfg.webOrigin},payload:{challengeId:r.challengeId,code:sent.code}});assert.equal(response.statusCode,200);assert.equal(response.json().id,a.id);assert.ok(!response.body.includes('token'));
   const cookie=response.headers['set-cookie'];assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/);
   const snap=await app.inject({url:'/api/web/v3/bootstrap',headers:{cookie:cookie.split(';')[0],'x-symbols-account':a.id}});assert.equal(snap.json().profile.email,'alice@example.com');
   const denied=await app.inject({method:'POST',url:'/api/web/v3/account/email/request',headers:{origin:'https://evil.test'},payload:{email:'alice@example.com'}});assert.equal(denied.statusCode,403);
  });
  await t.test('unknown emails are not revealed; expired codes and failed delivery cannot authenticate',async()=>{
   const count=mail.length,r=value(await post(null,'account/email/request',{email:'unknown@example.com'}));assert.equal(mail.length,count);assert.equal((await post(null,'account/email/verify',{challengeId:r.challengeId,code:'123456'})).statusCode,400);
   const expired=value(await post(null,'account/email/request',{email:'alice@example.com'})),sent=mail.find(m=>m.challengeId===expired.challengeId);await pool.query("UPDATE email_challenges SET expires=now()-interval '1 second' WHERE id=$1",[expired.challengeId]);
   assert.equal((await post(null,'account/email/verify',{challengeId:expired.challengeId,code:sent.code})).statusCode,400);
   const service=createEmailAuth(pool,cfg,async()=>{throw Error('delivery unavailable');});await assert.rejects(service.request('failure@example.com','bind',stranger.id));assert.equal((await one(pool,"SELECT count(*) n FROM email_challenges WHERE email='failure@example.com'")).n,'0');
   assert.equal(createEmailAuth(pool,{}).ready,false);
  });
  await t.test('account deletion cascades community, IDs, email and durable achievements',async()=>{
   await run(a,'delete-account',{confirm:true});for(const table of ['player_directory','email_accounts','player_results'])assert.equal((await one(pool,'SELECT count(*) n FROM '+table+' WHERE '+(table==='player_results'?'owner':'profile_id')+'=$1',[a.id])).n,'0');
   assert.equal((await one(pool,'SELECT count(*) n FROM friend_messages WHERE sender=$1 OR recipient=$1',[a.id])).n,'0');
  });
 }finally{if(app)await app.close();await pool.end();await admin.query('DROP DATABASE '+name+' WITH (FORCE)');await admin.end();}
});
