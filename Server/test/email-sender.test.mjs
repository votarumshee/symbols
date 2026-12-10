import test from 'node:test';
import assert from 'node:assert/strict';
import {emailSender,normalizeEmail} from '../src/services/email-auth.mjs';
test('email sender sends code only to fixed HTTPS provider and hides provider failures',async()=>{
 const cfg={mailApiKey:'synthetic-provider-key',mailFrom:'Symbols <test@example.test>'};let request;
 const send=emailSender(cfg,async(url,options)=>{request={url,options};return {ok:true};});
 await send({email:'player@example.test',code:'123456',challengeId:'synthetic-challenge'});
 assert.equal(request.url,'https://api.resend.com/emails');assert.equal(request.options.headers['Idempotency-Key'],'synthetic-challenge');
 const body=JSON.parse(request.options.body);assert.deepEqual(body.to,['player@example.test']);assert.match(body.text,/123456/);assert.equal(body.from,cfg.mailFrom);
 for(const response of [async()=>({ok:false,body:'private provider details'}),async()=>{throw Error('private credential');}]){
  await assert.rejects(emailSender(cfg,response)({email:'player@example.test',code:'123456',challengeId:'x'}),e=>e.code==='MAIL_UNAVAILABLE'&&!e.message.includes('private'));
 }
 assert.equal(emailSender({}),null);assert.equal(normalizeEmail(' Player@Example.Test '),'player@example.test');assert.throws(()=>normalizeEmail('not an email'));
});
