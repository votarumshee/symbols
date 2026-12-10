import {randomInt,randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
import {transaction,one,lockVaults} from '../repositories/db.mjs';
import {limit,session} from './accounts.mjs';
import {ApiError,requireValue} from './errors.mjs';
import {saveVaults} from './state.mjs';

export const emailRequestSchema={type:'object',additionalProperties:false,required:['email'],properties:{email:{type:'string',minLength:3,maxLength:254}}};
export const emailVerifySchema={type:'object',additionalProperties:false,required:['challengeId','code'],properties:{challengeId:{type:'string',format:'uuid'},code:{type:'string',pattern:'^[0-9]{6}$'}}};
export function normalizeEmail(email){
 requireValue(typeof email==='string'&&email.length<=254,'Проверь адрес почты');email=email.trim().toLowerCase();
 requireValue(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email)&&!email.includes('..'),'Проверь адрес почты');return email;
}
export function emailSender(cfg,request=fetch){
 if(!cfg.mailApiKey||!cfg.mailFrom)return null;
 return async({email,code,challengeId})=>{
  let response;
  try{response=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.mailApiKey,'Content-Type':'application/json','Idempotency-Key':challengeId},signal:AbortSignal.timeout(15000),body:JSON.stringify({from:cfg.mailFrom,to:[email],subject:'Код входа в «Символы»',text:`Твой код: ${code}. Он действует 10 минут. Никому его не сообщай. Если ты не запрашивал код, просто проигнорируй письмо.`})});}
  catch{throw new ApiError(503,'MAIL_UNAVAILABLE','Не удалось отправить письмо. Попробуй позже.');}
  if(!response.ok)throw new ApiError(503,'MAIL_UNAVAILABLE','Не удалось отправить письмо. Попробуй позже.');
 };
}
export function createEmailAuth(pool,cfg,send=emailSender(cfg)){
 const ready=!!send&&typeof cfg.mailCodeSecret==='string'&&cfg.mailCodeSecret.length>=32;
 const digest=(id,code)=>createHmac('sha256',cfg.mailCodeSecret).update(id+':'+code).digest('hex');
 return {
  ready,
  async request(email,purpose,owner=null){
   if(!ready)throw new ApiError(503,'MAIL_NOT_CONFIGURED','Вход по почте пока не подключён. Текущий аккаунт сохранён; можно использовать код восстановления.');
   email=normalizeEmail(email);requireValue(['bind','login'].includes(purpose)&&((purpose==='bind')===!!owner),'Некорректный запрос');
   await limit(pool,'mail:'+email,5,900);if(owner)await limit(pool,'mail-owner:'+owner,5,900);
   const challengeId=randomUUID(),code=String(randomInt(0,1000000)).padStart(6,'0');
   const stored=await transaction(pool,async c=>{
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['mail:'+email]);
    const account=await one(c,'SELECT profile_id FROM email_accounts WHERE email=$1',[email]);
    if(purpose==='login'&&!account||purpose==='bind'&&account&&account.profile_id!==owner)return false;
    await c.query('UPDATE email_challenges SET consumed=true WHERE email=$1 AND purpose=$2 AND consumed=false',[email,purpose]);
    await c.query("INSERT INTO email_challenges(id,email,owner,purpose,code_hash,expires) VALUES($1,$2,$3,$4,$5,now()+interval '10 minutes')",[challengeId,email,owner,purpose,digest(challengeId,code)]);return true;
   });
   if(stored)try{await send({email,code,challengeId});}catch(e){await pool.query('DELETE FROM email_challenges WHERE id=$1',[challengeId]);throw e;}
   // The response never reveals whether an email belongs to an account.
   return {challengeId,expiresIn:600};
  },
  async verify(c,b,purpose,owner=null){
   if(!ready)throw new ApiError(503,'MAIL_NOT_CONFIGURED','Вход по почте пока не подключён');
   const lookup=await one(c,'SELECT email FROM email_challenges WHERE id=$1',[b.challengeId]);if(!lookup)return null;
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['mail:'+lookup.email]);
   const row=await one(c,'SELECT * FROM email_challenges WHERE id=$1 FOR UPDATE',[b.challengeId]);
   if(!row||row.purpose!==purpose||row.owner!==owner||row.consumed||row.attempts>=5||new Date(row.expires).getTime()<=Date.now())return null;
   const expected=Buffer.from(row.code_hash,'hex'),actual=Buffer.from(digest(b.challengeId,b.code),'hex');
   await c.query('UPDATE email_challenges SET attempts=attempts+1 WHERE id=$1',[row.id]);
   if(!timingSafeEqual(expected,actual))return null;
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['mail:'+row.email]);
   await c.query('UPDATE email_challenges SET consumed=true WHERE id=$1',[row.id]);
   if(purpose==='bind'){
    const taken=await one(c,'SELECT profile_id FROM email_accounts WHERE email=$1',[row.email]);if(taken&&taken.profile_id!==owner)return null;
    const [v]=await lockVaults(c,[owner]);
    await c.query('DELETE FROM email_accounts WHERE profile_id=$1',[owner]);
    await c.query('INSERT INTO email_accounts(email,profile_id) VALUES($1,$2)',[row.email,owner]);
    v.d.email=row.email;await saveVaults(c,[v],null,null,Date.now());return {bound:true};
   }
   const account=await one(c,'SELECT profile_id FROM email_accounts WHERE email=$1',[row.email]);return account?session(c,account.profile_id):null;
  }
 };
}
