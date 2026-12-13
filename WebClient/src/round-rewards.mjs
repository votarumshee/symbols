export const rubyIcon='<svg class="ruby-gem" viewBox="0 0 64 58" aria-hidden="true"><path fill="#ff5a85" d="M14 3h36l12 18-30 34L2 21Z"/><path fill="#ffb5d0" d="m14 3 8 18H2Z"/><path fill="#ff87b1" d="m14 3 18 2-10 16Z"/><path fill="#ffdae6" d="m32 5 10 16H22Z"/><path fill="#ed2865" d="m50 3 12 18H42Z"/><path fill="#bf1252" d="M62 21 32 55l10-34Z"/><path fill="#ff4886" d="m2 21 30 34-10-34Z"/><path fill="#f31b66" d="m22 21 10 34 10-34Z"/><path fill="none" stroke="#fff8" stroke-width="2" d="m14 3 8 18h20L50 3M32 5l10 16"/><path fill="#fff" d="m14 7 1.5 4.5L20 13l-4.5 1.5L14 19l-1.5-4.5L8 13l4.5-1.5Z"/></svg>';

export function acknowledgeRound(account,game,storage=globalThis.sessionStorage){
 if(game?.status!=='done')return;
 try{storage.setItem('round-reward:'+account+':'+game.id,'1');}catch{}
}

export function pendingRoundReward(account,game,storage=globalThis.sessionStorage){
 if(game?.status!=='done'||!game.results?.[account])return false;
 if(game.series&&!game.series.closed)return true;
 try{return !storage.getItem('round-reward:'+account+':'+game.id);}catch{return true;}
}

function updateSeriesChoice(d,game,account){
 const series=game.series,ongoing=series&&!series.closed,ready=ongoing&&series.ready.includes(account),button=d.querySelector('#round-replay');
 button.disabled=!!ready;button.textContent=ongoing?(ready?'Ждём соперника…':'Следующий раунд'):series?'Новая рейтинговая серия':'Играть ещё';
 d.querySelector('#round-series').textContent=series?`Рейтинговая серия · раунд ${series.round} из ${series.total} · счёт ${series.score.join(':')}`:'';
 d.querySelector('#round-status').textContent=ongoing?(ready?'Ты готов. Ждём, пока соперник продолжит.':'Следующий раунд — с тем же соперником. На продолжение есть 90 секунд.'):(series?.reason??'');
}

export function roundRewards({current,storage,onReplay,onMenu}){
 const seen=new Set();let timer;
 return ({account,game,page})=>{
  const previous=document.querySelector('#round-reward-dialog');if(previous&&(page!=='game'||previous.dataset.matchId!==game?.id||previous.dataset.account!==account))previous.close();else if(previous&&game?.status==='done')updateSeriesChoice(previous,game,account);
  if(page!=='game'||game?.status!=='done')return;
  const result=game.results?.[account];if(!result)return;
  const key='round-reward:'+account+':'+game.id;
  if(seen.has(key))return;
  if(!pendingRoundReward(account,game,storage??globalThis.sessionStorage))return;
  seen.add(key);clearTimeout(timer);
  const valid=()=>{const v=current();return v.account===account&&v.page==='game'&&v.game?.id===game.id&&v.game.status==='done';};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(result.won&&!reduced){
   const fx=document.createElement('div');fx.className='victory-fireworks';fx.setAttribute('aria-hidden','true');
   fx.innerHTML=Array.from({length:48},(_,i)=>`<i style="--a:${i*137.5}deg;--distance:${90+i%7*27}px;--color:hsl(${i*47%360} 95% 65%);--delay:${i%4*120}ms;--x:${20+i%3*30}%"></i>`).join('');document.body.append(fx);setTimeout(()=>fx.remove(),2200);
  }
  const show=()=>{
   if(!valid())return;
   if(document.querySelector('dialog[open]')){timer=setTimeout(show,200);return;}
   const d=document.createElement('dialog');d.id='round-reward-dialog';d.dataset.matchId=game.id;d.dataset.account=account;d.setAttribute('aria-labelledby','reward-title');
   d.innerHTML=`<h2 id="reward-title">${result.won?'Победа!':'Раунд завершён'}</h2><p id="round-series"></p><p>Награда за раунд</p><div class="reward-rubies">${rubyIcon}<strong>+${Number(result.bucks??0)}</strong><span>рубинов</span></div>${result.dailyRubies?`<p>За задания: +${Number(result.dailyRubies)} рубинов</p>`:''}<p class="reward-xp">+${Number(result.xp??0)} опыта</p><p id="round-status" role="status"></p><div class="round-actions"><button class="primary" id="round-replay">Играть ещё</button><button class="choice" id="round-menu">В меню</button></div><button class="quiet" id="reward-continue">Подробности результата</button>`;
   d.querySelector('#round-replay').onclick=()=>onReplay?.(d);d.querySelector('#round-menu').onclick=()=>onMenu?.(d);d.querySelector('#reward-continue').onclick=()=>d.close();d.addEventListener('close',()=>{try{(storage??globalThis.sessionStorage).setItem(key,'1');}catch{}d.remove();},{once:true});document.body.append(d);updateSeriesChoice(d,game,account);d.showModal();
  };
  timer=setTimeout(show,result.won&&!reduced?850:0);
 };
}
