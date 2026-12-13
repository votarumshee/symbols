import {TYPES} from '../domain/engine.mjs';
import {dailyView} from '../domain/daily.mjs';
import {tutorialAdvice} from '../domain/tutorial.mjs';
import {BASE} from '../domain/economy.mjs';
import {levelInfo} from '../domain/progression.mjs';
// Explicit allowlists: new internal fields never become public by accident.
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,structuredClone(o[k])]));
export function profileView(d){const v=pick(d,['nick','kingSkin','ownedKingSkins','email','tutorialDone','balanceCents','rubyReserveCents','inventory','xp','rank','rankProgress','trialRun','history','quests','game','ownedSkins','skins','avatar','ownedAvatars','upgrades','frame','cases','lastCaseDrop','levelRewards']);v.daily=dailyView(d);v.wheel=d.wheel??null;v.skins={};v.ownedSkins={};v.balanceCents=String(d.balanceCents);v.level=levelInfo(d.xp);return v;}
export function matchView(s,user,revision){
 if(!s)return null;
 const seats=s.players.flatMap((p,i)=>p.id===user&&!p.bot?[i]:[]);
 if(!seats.length)throw Error('Партия недоступна');
 const v=pick(s,['id','mode','size','capacity','status','created','deadline','code','tutorial','level','started','actor','turnAt','finished','reason','damage','blocks']);
 if(s.series)v.series=pick(s.series,['id','round','total','score','ready','deadline','closed','reason']);
 v.revision=String(revision);v.seats=seats;
 v.players=s.players.map(p=>({...pick(p,['id','publicId','nick','avatar','frame','level','rank','kingSkin','bot']),skins:{},symbols:p.bot?(p.level>=3?Object.keys(TYPES):BASE):[...new Set([...BASE,...Object.keys(p.inventory??{}).filter(t=>p.inventory[t]>0),...Object.keys(s.usedSymbols?.[s.players.indexOf(p)]??{})])]}));
 v.board=s.g?pick(s.g,['width','rows','height','boards','hp','maxHp','kingHp','kingMax','current','pending','extra','turn','winner']):null;
 v.uses=s.g?Object.fromEntries(seats.map(i=>[i,s.g.playerStocks?.[i]??{}])):{};
 v.result=s.results?.[user]??null;
 // Public visual data only: traces come from completed authoritative moves.
 v.effects=(s.events??[]).map(e=>({...pick(e,['projectile','direction','player','actor','damage','reflected','hitKing']),path:(e.path??[]).map(c=>pick(c,['side','index','reflected'])),impacts:(e.impacts??[]).map(c=>pick(c,['side','index','reflected','kind','symbol','damage']))}));
 v.advice=null;
 if(s.tutorial&&seats.includes(0)&&s.actor===0&&s.g&&s.status!=='done'){
  const copy=structuredClone(s.g);copy.allowed=[BASE,BASE];copy.stocks[0]=copy.playerStocks?.[0]??copy.stocks[0];
  v.advice=s.status==='setup'?{move:{type:'king',index:(copy.rows-1)*copy.width+Math.floor(copy.width/2)},text:'Поставь короля в подсвеченную клетку крайнего ряда. Его нужно защищать.'}:tutorialAdvice(copy);
 }
 return v;
}
export function patch(before,after){const result={};for(const k of new Set([...Object.keys(before??{}),...Object.keys(after??{})])){if(JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]))result[k]=after?.[k]??null;}return result;}
export function matchPatch(before,after){
 if(!before||!after||before.id!==after.id||!before.board&&after.board)return {snapshot:after};
 const delta=patch(before,after);
 if(delta.board&&before.board&&after.board){const fields=patch(before.board,after.board);delete fields.boards;
 const cells=[];for(let side=0;side<2;side++)for(let index=0;index<after.board.boards[side].length;index++)if(JSON.stringify(before.board.boards[side][index])!==JSON.stringify(after.board.boards[side][index]))cells.push({side,index,value:after.board.boards[side][index]});
 delta.board={...fields,cells};
 }return {baseRevision:before.revision,patch:delta};
}
