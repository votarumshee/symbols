const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function showEmail({client,modal,bind=false,onSuccess}){
 let challengeId=null,email='';
 const d=modal(bind?'Сохранить аккаунт на почту':'Войти по почте',`<p>${bind?'Подтверди свою почту. На другом устройстве сможешь открыть этот же аккаунт по коду из письма.':'Укажи подтверждённую почту своего аккаунта. Мы отправим новый одноразовый код.'}</p><form id="email-form"><label for="account-email">Почта</label><input id="account-email" type="email" maxlength="254" autocomplete="email" required><button class="primary">Получить код</button></form><p id="email-status" role="status"></p>`);
 const base='account/email/'+(bind?'bind/':'');let working=false;
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault();if(working)return;working=true;
  const button=d.querySelector('button.primary');button.disabled=true;
  try{
   if(!challengeId){
    email=d.querySelector('#account-email').value;
    const r=await client.request(base+'request',{email});challengeId=r.challengeId;
    d.querySelector('form').innerHTML=`<p>Если эта почта доступна для входа, письмо отправлено на ${esc(email)}. Проверь также папку «Спам».</p><label for="email-code">Код из письма</label><input id="email-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required><button class="primary">${bind?'Подтвердить почту':'Войти'}</button>`;
    d.querySelector('#email-status').textContent='Код действует 10 минут. Никому его не сообщай.';
   }else{
    if(!bind)client.stop();
    const result=await client.request(base+'verify',{challengeId,code:d.querySelector('#email-code').value});
    await onSuccess(result);d.close();
   }
  }catch(err){if(!bind&&client.session)client.start();d.querySelector('#email-status').textContent=err.message;}
  finally{working=false;const b=d.querySelector('button.primary');if(b)b.disabled=false;}
 };
}
