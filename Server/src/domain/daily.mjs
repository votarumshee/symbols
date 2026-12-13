import {addMoney} from './money.mjs';
export const wheelPrizes=[5,10,15,20,25,50];
export const gameDay=now=>new Date(now+10800000).toISOString().slice(0,10);
const tasks=[{id:'clean',title:'Победи без полученного урона',goal:1,rubies:1},{id:'blocks',title:'Уничтожь 3 вражеских блока',goal:3,rubies:2},{id:'wins',title:'Выиграй 2 партии',goal:2,rubies:2},{id:'games',title:'Заверши 3 партии',goal:3,rubies:1},{id:'win',title:'Одержи победу',goal:1,rubies:1}];
export function dailyView(d,now=Date.now()){
 const day=gameDay(now),offset=Math.floor((now+10800000)/86400000)%tasks.length,state=d.dailyState?.day===day?d.dailyState:{progress:{},paid:[]};
 return {day,tasks:Array.from({length:3},(_,i)=>tasks[(offset+i)%tasks.length]).map(t=>({...t,progress:Math.min(t.goal,state.progress[t.id]??0),paid:state.paid.includes(t.id)})),freeSpin:d.wheel?.freeDay!==day,wheelPrizes};
}
export function dailyFinish(d,{won,damage,blocks},now){
 const view=dailyView(d,now);if(d.dailyState?.day!==view.day)d.dailyState={day:view.day,progress:{},paid:[]};
 const state=d.dailyState,delta={clean:won&&damage===0?1:0,blocks,wins:won?1:0,win:won?1:0,games:1};let reward=0;
 for(const t of view.tasks){state.progress[t.id]=Math.min(t.goal,(state.progress[t.id]??0)+(delta[t.id]??0));if(state.progress[t.id]>=t.goal&&!state.paid.includes(t.id)){state.paid.push(t.id);reward+=t.rubies;}}
 addMoney(d,reward*100);return reward;
}
export function spinWheel(d,free,now,index){
 const day=gameDay(now),available=d.wheel?.freeDay!==day;
 if(free!==available)throw Error('Обнови колесо: бесплатный спин доступен один раз в день');
 if(!free)addMoney(d,-2500);
 const prize=wheelPrizes[index];if(prize===undefined)throw Error('Некорректный результат колеса');
 addMoney(d,prize*100);d.wheel={freeDay:free?day:d.wheel.freeDay,lastPrize:prize,lastAt:now};return {prize,paid:!free};
}
