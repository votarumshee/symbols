import {randomUUID} from 'node:crypto';
import {one} from '../repositories/db.mjs';
import {requireValue} from './errors.mjs';
import {start} from './game.mjs';

export async function visible(c,id,target){return target!==id&&!!await one(c,`SELECT 1 FROM profiles p WHERE p.id=$2 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=$1 AND target=$2) OR (owner=$2 AND target=$1))`,[id,target]);}
async function friends(c,id,target){return !!await one(c,"SELECT 1 FROM friendships WHERE least(sender,recipient)=least($1,$2) AND greatest(sender,recipient)=greatest($1,$2) AND status='accepted'",[id,target]);}
export async function playerCard(c,id,publicId){
 const p=await one(c,`SELECT p.id,p.nick,d.public_id AS "publicId",v.data->'rank' rank,v.data->'xp' xp,v.data->>'avatar' avatar
 FROM player_directory d JOIN profiles p ON p.id=d.profile_id JOIN vaults v ON v.profile_id=p.id WHERE d.public_id=$1`,[publicId]);
 requireValue(p&&(p.id===id||await visible(c,id,p.id)),'Игрок недоступен',404);
 return {player:p};
}
export async function communityView(c,id){
 const people=(await c.query(`SELECT f.sender,f.recipient,f.status,p.id,p.nick,d.public_id AS "publicId"
 FROM friendships f JOIN profiles p ON p.id=CASE WHEN f.sender=$1 THEN f.recipient ELSE f.sender END JOIN player_directory d ON d.profile_id=p.id
 WHERE (f.sender=$1 OR f.recipient=$1) AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=$1 AND target=p.id) OR (owner=p.id AND target=$1)) ORDER BY f.created DESC LIMIT 500`,[id])).rows;
 const invites=(await c.query(`SELECT i.id,i.sender,i.recipient,i.arena_id AS "matchId",p.nick,i.expires FROM lobby_invites i JOIN profiles p ON p.id=i.sender JOIN arenas a ON a.id=i.arena_id
 WHERE i.recipient=$1 AND i.state='pending' AND i.expires>now() AND a.status='waiting'
 AND EXISTS(SELECT 1 FROM friendships f WHERE least(f.sender,f.recipient)=least(i.sender,i.recipient) AND greatest(f.sender,f.recipient)=greatest(i.sender,i.recipient) AND f.status='accepted')
 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=$1 AND target=i.sender) OR (owner=i.sender AND target=$1)) ORDER BY i.created DESC LIMIT 100`,[id])).rows;
 return {friends:people.filter(p=>p.status==='accepted'),incoming:people.filter(p=>p.status==='pending'&&p.recipient===id),outgoing:people.filter(p=>p.status==='pending'&&p.sender===id),invites};
}
export async function messages(c,id,target,before){
 requireValue(await visible(c,id,target)&&await friends(c,id,target),'Чат доступен только друзьям',403);
 const rows=(await c.query(`SELECT id::text,sender,body,created FROM friend_messages WHERE least(sender,recipient)=least($1,$2) AND greatest(sender,recipient)=greatest($1,$2) AND ($3::bigint IS NULL OR id<$3) ORDER BY friend_messages.id DESC LIMIT 51`,[id,target,before??null])).rows;
 return {messages:rows.slice(0,50).reverse(),nextBefore:rows.length>50?rows[49].id:null};
}
export async function reactions(c,id,matchId){
 requireValue(await one(c,'SELECT 1 FROM arena_members WHERE arena_id=$1 AND profile_id=$2',[matchId,id]),'Партия недоступна',404);
 return {reactions:(await c.query(`SELECT r.id::text,r.sender,p.nick,r.emoji,r.created FROM match_reactions r JOIN profiles p ON p.id=r.sender WHERE r.arena_id=$1 AND r.created>now()-interval '30 seconds' AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=$2 AND target=r.sender) OR (owner=r.sender AND target=$2)) ORDER BY r.id DESC LIMIT 20`,[matchId,id])).rows.reverse()};
}
export async function communityCommand(c,id,kind,b,key,now){
 if(kind==='react'){
  const arena=await one(c,'SELECT data,status FROM arenas WHERE id=$1 FOR SHARE',[b.matchId]);
  requireValue(arena&&['setup','play'].includes(arena.status)&&arena.data.mode!=='local'&&arena.data.players.some(p=>p.id===id&&!p.bot),'Реакция недоступна',403);
  const last=await one(c,"SELECT 1 FROM match_reactions WHERE sender=$1 AND created>now()-interval '3 seconds'",[id]);requireValue(!last,'Подожди перед следующей реакцией',429);
  const r=await one(c,'INSERT INTO match_reactions(arena_id,sender,emoji) VALUES($1,$2,$3) RETURNING id::text',[b.matchId,id,b.emoji]);return {reactionId:r.id};
 }
 if(kind==='friend-request'){
  const target=(await playerCard(c,id,b.publicId)).player.id;requireValue(await visible(c,id,target),'Нельзя добавить себя',400);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[[id,target].sort().join(':friend:')]);
  requireValue(await visible(c,id,target),'Игрок недоступен',404);
  const count=await one(c,'SELECT count(*)::int n FROM friendships WHERE sender=$1 OR recipient=$1',[id]);requireValue(count.n<500,'Список друзей и заявок заполнен');
  await c.query("INSERT INTO friendships(sender,recipient,status) VALUES($1,$2,'pending') ON CONFLICT DO NOTHING",[id,target]);return {target};
 }
 if(kind==='invite-answer'){
  let invite=await one(c,'SELECT * FROM lobby_invites WHERE id=$1',[b.id]);
  requireValue(invite&&invite.recipient===id,'Приглашение недоступно',404);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[[id,invite.sender].sort().join(':friend:')]);
  invite=await one(c,'SELECT * FROM lobby_invites WHERE id=$1 FOR UPDATE',[b.id]);
  requireValue(invite&&invite.recipient===id&&invite.state==='pending'&&new Date(invite.expires).getTime()>now,'Приглашение недоступно',409);
  requireValue(await visible(c,id,invite.sender)&&await friends(c,id,invite.sender),'Приглашение недоступно',403);
  let result={};
  if(b.accept){
   const room=await one(c,'SELECT code FROM arenas WHERE id=$1',[invite.arena_id]);requireValue(room,'Комната недоступна',404);
   result=await start(c,id,{mode:'room',code:room.code},key,now);requireValue(result.matchId===invite.arena_id,'Сначала заверши текущую партию',409);
  }
  await c.query('UPDATE lobby_invites SET state=$2 WHERE id=$1',[b.id,b.accept?'accepted':'declined']);return result;
 }
 const target=b.target;
 if(['friend-message','lobby-invite'].includes(kind))await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[[id,target].sort().join(':friend:')]);
 requireValue(await visible(c,id,target),'Игрок недоступен',404);
 if(['friend-answer','friend-remove'].includes(kind)){
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[[id,target].sort().join(':friend:')]);
  if(kind==='friend-answer'){
   const r=await c.query(b.accept?"UPDATE friendships SET status='accepted' WHERE sender=$1 AND recipient=$2 AND status='pending'":"DELETE FROM friendships WHERE sender=$1 AND recipient=$2 AND status='pending'",[target,id]);requireValue(r.rowCount,'Заявка недоступна',409);
  }else await c.query('DELETE FROM friendships WHERE least(sender,recipient)=least($1,$2) AND greatest(sender,recipient)=greatest($1,$2)',[id,target]);
  return {target};
 }
 requireValue(await friends(c,id,target),'Доступно только друзьям',403);
 if(kind==='friend-message'){
  const body=b.text.trim();requireValue(body.length>=1&&body.length<=1000,'Сообщение: 1–1000 символов');
  const r=await one(c,'INSERT INTO friend_messages(sender,recipient,body) VALUES($1,$2,$3) RETURNING id::text',[id,target,body]);return {messageId:r.id};
 }
 requireValue(kind==='lobby-invite','Неизвестная команда');
 // start() reuses an existing room or creates a new friend room; no public matchmaking is invited.
 const result=await start(c,id,{mode:'room',small:b.small??true},key,now);
 const room=await one(c,'SELECT data,mode,status FROM arenas WHERE id=$1 FOR UPDATE',[result.matchId]);
 requireValue(room?.mode==='room'&&room.status==='waiting'&&room.data.players.some(p=>p.id===id),'Сначала создай свободную комнату',409);
 await c.query("UPDATE lobby_invites SET state='declined' WHERE sender=$1 AND recipient=$2 AND state='pending'",[id,target]);
 const inviteId=randomUUID();await c.query("INSERT INTO lobby_invites(id,sender,recipient,arena_id,expires) VALUES($1,$2,$3,$4,to_timestamp($5/1000.0))",[inviteId,id,target,result.matchId,now+300000]);
 return {...result,inviteId};
}
