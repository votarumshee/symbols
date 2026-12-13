export const REACTIONS={cry:'😢',laugh:'😂',angry:'😠',happy:'😊',clown:'🤡'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function communityUI({client,command,modal,onInvite,onReaction=()=>{}}){
 let panel=null,panelAccount=null,data=null,tab='friends',peer=null,chat=[],before=null,polling=false,error='',draft='',query='',lastReaction='0',reactionMatch=null;
 const get=async path=>{const c=client.context(),r=await client.request(path,undefined,undefined,undefined,c);client.assertCurrent(c);return r;};
 let work=Promise.resolve();
 const serial=fn=>{const task=work.then(fn);work=task.catch(()=>{});return task;};
 const run=fn=>()=>{const context=client.context();return serial(async()=>{polling=true;error='';try{client.assertCurrent(context);await fn();}catch(e){error=e.message;}finally{polling=false;draw();}});};
 const entry=p=>`<button class="choice friend-entry" data-chat="${esc(p.id)}"><strong>${esc(p.nick)}</strong><small>ID ${esc(p.publicId)}</small></button>`;
 function draw(){
  if(!panel)return;
  panel.setAttribute('aria-busy',String(polling));
  const active=panel.contains(document.activeElement)?document.activeElement?.id:null;
  const scroll=panel.querySelector('.friend-chat')?.scrollTop;
  const incoming=(data?.incoming??[]).map(p=>`<article><strong>${esc(p.nick)}</strong> · ${esc(p.publicId)}<button class="choice" data-friend-accept="${esc(p.id)}">Принять</button><button class="quiet" data-friend-decline="${esc(p.id)}">Отклонить</button></article>`).join('')||'<p>Заявок пока нет.</p>';
  const outgoing=(data?.outgoing??[]).map(p=>`<article>${esc(p.nick)} · ${esc(p.publicId)}<button class="quiet" data-friend-cancel="${esc(p.id)}">Отменить заявку</button></article>`).join('')||'<p>Ты ещё не отправлял заявки.</p>';
  document.body.classList.toggle('has-friend-chat',!panel.hidden&&!!peer);
  panel.innerHTML=`<header><strong>Друзья</strong><button class="quiet" id="friends-refresh" aria-label="Обновить друзей">↻</button></header>${error?`<p role="alert">${esc(error)}</p>`:''}${peer?`
   <h3 class="friend-chat-title">${esc(peer.nick)}</h3><div class="friend-actions"><button class="quiet" id="friends-back">← Друзья</button><button class="choice" id="invite-friend">Пригласить в лобби</button><button class="quiet" id="remove-friend">Удалить</button></div>
   <div class="friend-chat" tabindex="0" aria-label="Переписка">${before?'<button class="quiet" id="older-messages">Ранние сообщения</button>':''}${chat.map(m=>`<p class="${m.sender===client.session?.id?'message-own':''}"><strong>${m.sender===client.session?.id?'Ты':esc(peer.nick)}</strong><span>${esc(m.body)}</span><time>${esc(new Date(m.created).toLocaleString('ru-RU'))}</time></p>`).join('')||'<p>Напиши первое сообщение.</p>'}</div>
   <form id="friend-message-form"><label for="friend-message">Сообщение</label><textarea id="friend-message" maxlength="1000" required>${esc(draft)}</textarea><button class="primary">Отправить</button></form>`:`
   <form id="friend-search"><label for="friend-id">Найти по ID</label><input id="friend-id" inputmode="numeric" pattern="[1-9][0-9]{8}" maxlength="9" required value="${esc(query)}" placeholder="9 цифр"><button class="primary">Найти</button></form>
   <div class="friends-list">${(data?.invites??[]).map(i=>`<article><p>${esc(i.nick)} приглашает в лобби</p><button class="choice" data-invite-accept="${esc(i.id)}">Принять</button><button class="quiet" data-invite-decline="${esc(i.id)}">Отклонить</button></article>`).join('')}${tab==='friends'?(data?.friends??[]).map(entry).join('')||'<p>Пока нет друзей. Отправь заявку по ID.</p>':tab==='requests'?incoming:outgoing}</div>`}
   <nav class="friends-tabs"><button class="choice" data-friends-tab="friends">Друзья</button><button class="choice" data-friends-tab="outgoing">Мои заявки</button><button class="choice ${(data?.incoming.length??0)>0?'has-requests':''}" data-friends-tab="requests">Входящие <span class="request-badge">${data?.incoming.length??0}</span></button></nav>`;
  panel.querySelector('#friend-id')?.addEventListener('input',e=>query=e.target.value);
  panel.querySelector('#friend-message')?.addEventListener('input',e=>draft=e.target.value);
  panel.querySelectorAll('[data-friends-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.friendsTab;peer=null;chat=[];before=null;draw();});
  panel.querySelector('#friends-refresh')?.addEventListener('click',run(refresh));
  panel.querySelector('#friend-search')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{const r=await get('players/'+encodeURIComponent(query));await showPlayer(r.player);})()});
  panel.querySelectorAll('[data-chat]').forEach(b=>b.onclick=run(async()=>{peer=data.friends.find(p=>p.id===b.dataset.chat);draft='';await loadChat();}));
  panel.querySelector('#friends-back')?.addEventListener('click',run(async()=>{peer=null;chat=[];before=null;await refresh();}));
  panel.querySelector('#older-messages')?.addEventListener('click',run(async()=>{const r=await get('messages?target='+encodeURIComponent(peer.id)+'&before='+before);chat=[...r.messages,...chat];before=r.nextBefore;}));
  panel.querySelector('#friend-message-form')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{await command('friend-message',{target:peer.id,text:draft});draft='';await loadChat();})()});
  panel.querySelector('#invite-friend')?.addEventListener('click',run(async()=>{await command('lobby-invite',{target:peer.id});await onInvite();close();}));
  panel.querySelector('#remove-friend')?.addEventListener('click',run(async()=>{await command('friend-remove',{target:peer.id});peer=null;await refresh();}));
  for(const [attr,kind,accept] of [['friend-accept','friend-answer',true],['friend-decline','friend-answer',false],['friend-cancel','friend-remove',false]]){
   panel.querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=run(async()=>{await command(kind,{target:b.getAttribute('data-'+attr),...(kind==='friend-answer'?{accept}:{})});await refresh();}));
  }
  for(const accept of [true,false])panel.querySelectorAll('[data-invite-'+(accept?'accept':'decline')+']').forEach(b=>b.onclick=run(async()=>{await command('invite-answer',{id:b.getAttribute('data-invite-'+(accept?'accept':'decline')),accept});if(accept){await onInvite();close();}else await refresh();}));
  const list=panel.querySelector('.friend-chat');if(list)list.scrollTop=scroll??list.scrollHeight;
  if(active){const el=panel.querySelector('#'+active);el?.focus();if(el?.setSelectionRange&&el.tagName==='TEXTAREA')el.setSelectionRange(el.value.length,el.value.length);}
 }
 async function refresh(){data=await get('community');if(peer){if(!data.friends.some(p=>p.id===peer.id)){peer=null;chat=[];}else await loadChat();}}
 async function loadChat(){const r=await get('messages?target='+encodeURIComponent(peer.id));const initial=chat.length===0;chat=[...new Map([...chat,...r.messages].map(m=>[m.id,m])).values()].sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);if(initial)before=r.nextBefore;}
 function close(){panel?.remove();panel=null;panelAccount=null;data=null;peer=null;chat=[];draft='';document.body.classList.remove('with-friends','has-friend-chat');}
 function setVisible(visible){
  if(!visible){if(panel)panel.hidden=true;document.body.classList.remove('with-friends','has-friend-chat');return;}
  if(panelAccount!==client.session?.id)close();
  if(!panel){panelAccount=client.session?.id;panel=document.createElement('aside');panel.id='community-panel';panel.setAttribute('aria-label','Друзья и заявки');document.body.append(panel);draw();run(refresh)();}
  panel.hidden=false;document.body.classList.add('with-friends');document.body.classList.toggle('has-friend-chat',!!peer);
 }
 async function showPlayer(p){
  const d=modal(esc(p.nick),`<p>ID ${esc(p.publicId)}</p><p>${esc(p.rank?.name??'Без звания')} · ${esc(p.xp??0)} опыта</p><button class="choice" id="request-friend">Добавить в друзья</button><button class="quiet" id="report-peer">Пожаловаться</button><p id="player-status" role="status"></p>`);
  d.querySelector('#request-friend').onclick=async()=>{try{await command('friend-request',{publicId:p.publicId});d.querySelector('#player-status').textContent='Заявка отправлена';await refresh();if(panel)draw();}catch(e){d.querySelector('#player-status').textContent=e.message;}};
  d.querySelector('#report-peer').onclick=()=>{
   const f=modal('Пожаловаться',`<form id="peer-report"><label for="peer-report-text">Что произошло?</label><textarea id="peer-report-text" minlength="3" maxlength="500" required></textarea><button class="primary">Отправить жалобу</button><p role="status"></p></form>`);
   f.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await command('report',{target:p.id,reason:f.querySelector('textarea').value});f.querySelector('[role=status]').textContent='Жалоба отправлена';}catch(err){f.querySelector('[role=status]').textContent=err.message;}};
  };
 }
 return {
  close,setVisible,
  incomingCount:()=>data?.incoming.length??0,
  async open(){setVisible(true);await run(refresh)();},
  async player(publicId){try{await showPlayer((await get('players/'+encodeURIComponent(publicId))).player);}catch(e){modal('Игрок',`<p>${esc(e.message)}</p>`);}},
  async tick(game){
   if(polling||document.hidden||!client.session)return;
   const context=client.context();return serial(async()=>{polling=true;
   try{
    client.assertCurrent(context);
    await refresh();if(panel)draw();
    if(game&&['setup','play'].includes(game.status)&&game.mode!=='local'){
     if(reactionMatch!==game.id){lastReaction='0';reactionMatch=game.id;}
     const r=await get('reactions?matchId='+encodeURIComponent(game.id));
     for(const reaction of r.reactions){if(BigInt(reaction.id)>BigInt(lastReaction)){
      lastReaction=reaction.id;
      if(reaction.sender!==client.session.id)onReaction({...reaction,matchId:game.id});
     }}
    }
   }catch(e){if(panel){error=e.message;draw();}}finally{polling=false;panel?.setAttribute('aria-busy','false');}
   });
  }
 };
}
