import {randomUUID} from 'node:crypto';
import {one,lockVaults} from '../repositories/db.mjs';
import {member} from '../domain/rewards.mjs';
import {startArena} from '../domain/arena-engine.mjs';
import {endRatedSeries} from '../domain/rated-series.mjs';
import {saveArena,saveVaults} from './state.mjs';
import {requireValue} from './errors.mjs';

export async function continueRatedSeries(c,id,matchId,commandId,now){
 const row=await one(c,'SELECT * FROM arenas WHERE id=$1 FOR UPDATE',[matchId]);
 requireValue(row?.mode==='trial'&&row.status==='done'&&row.data.series&&row.data.players.some(p=>!p.bot&&p.id===id),'Серия недоступна',409);
 const s=structuredClone(row.data);
 if(s.series.closed)return {matchId:s.series.nextId??s.id,revision:row.revision,status:'series-closed'};
 const vs=await lockVaults(c,s.players.filter(p=>!p.bot).map(p=>p.id));
 if(vs.some(v=>v.d.game!==s.id)||now>=s.series.deadline){
  endRatedSeries(s,'Серия завершена: игрок не продолжил раунд');
  const saved=await saveArena(c,s,row);await saveVaults(c,vs,saved,commandId,now);
  return {matchId:s.id,revision:saved.revision,status:'series-closed'};
 }
 if(!s.series.ready.includes(id))s.series.ready.push(id);
 if(!s.players.every(p=>p.bot||s.series.ready.includes(p.id))){
  const saved=await saveArena(c,s,row);await saveVaults(c,vs,saved,commandId,now);
  return {matchId:s.id,revision:saved.revision,status:'waiting-for-opponent'};
 }
 const next={id:randomUUID(),mode:'trial',size:[...s.size],capacity:2,players:s.players.map(p=>p.bot?structuredClone(p):member(vs.find(v=>v.profile_id===p.id))),level:s.level,status:'setup',created:now,deadline:null,code:null,events:[],started:null,series:{id:s.series.id,round:s.series.round+1,total:5,score:[...s.series.score],ready:[],deadline:null,closed:false}};
 endRatedSeries(s);s.series.nextId=next.id;
 await saveArena(c,s,row);
 startArena(next,now);
 for(const v of vs)v.d.game=next.id;
 const saved=await saveArena(c,next,null);await saveVaults(c,vs,saved,commandId,now);
 return {matchId:next.id,revision:saved.revision,status:'started'};
}
