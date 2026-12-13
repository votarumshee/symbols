import {TYPES} from '../domain/engine.mjs';
const symbol={enum:['king',...Object.keys(TYPES)]};
const str=(maxLength=128)=>({type:'string',minLength:1,maxLength});
const obj=properties=>({type:'object',properties,additionalProperties:false});
const revision={type:'string',pattern:'^[0-9]{1,19}$'};
export const commandSchemas={
 wheel:{...obj({free:{type:'boolean'}}),required:['free']},
 'friend-request':{...obj({publicId:{type:'string',pattern:'^[1-9][0-9]{8}$'}}),required:['publicId']},
 'friend-answer':{...obj({target:str(),accept:{type:'boolean'}}),required:['target','accept']},
 'friend-remove':{...obj({target:str()}),required:['target']},
 'friend-message':{...obj({target:str(),text:str(1000)}),required:['target','text']},
 'lobby-invite':{...obj({target:str(),small:{type:'boolean'}}),required:['target']},
 'invite-answer':{...obj({id:str(),accept:{type:'boolean'}}),required:['id','accept']},
 react:{...obj({matchId:str(),emoji:{enum:['cry','laugh','angry','happy','clown']}}),required:['matchId','emoji']},
 promo:{...obj({code:str(40)}),required:['code']},
 'sell-symbol':{...obj({symbol:str(20),quantity:{type:'integer',minimum:1,maximum:100}}),required:['symbol']},
 wish:{...obj({text:{type:'string',minLength:3,maxLength:1000}}),required:['text']},
 'wish-like':{...obj({id:str(80),liked:{type:'boolean'}}),required:['id','liked']},
 start:obj({mode:{enum:['play','duel','team','trial','local','room']},small:{type:'boolean'},code:str(6)}),
 action:{...obj({matchId:str(),revision,action:{...obj({type:symbol,index:{type:'integer',minimum:0,maximum:279},dir:{type:'integer',minimum:0,maximum:7},source:{anyOf:[{type:'integer',minimum:0,maximum:279},{type:'null'}]},side:{type:'integer',minimum:0,maximum:1}}),required:['type']}}),required:['matchId','revision','action']},
 leave:{...obj({matchId:str(),revision}),required:['matchId','revision']},
 sell:{...obj({symbol:str(20),skin:str(30),price:{type:'string',pattern:'^[0-9]{1,14}([.,][0-9]{1,2})?$'},quantity:{type:'integer',minimum:1,maximum:100}}),required:['symbol','price']},
 buy:{...obj({id:str()}),required:['id']},cancel:{...obj({id:str()}),required:['id']},
 upgrade:{...obj({symbol:str(20),level:{type:'integer',minimum:0,maximum:30},max:{type:'boolean',description:'Buy all remaining upgrades to the existing cap, atomically; insufficient funds reject the whole purchase.'}}),required:['symbol','level']},
 frame:{...obj({frame:{anyOf:[{type:'integer',minimum:1,maximum:30},{type:'null'}]}}),required:['frame']},
 nickname:{...obj({nick:str(20)}),required:['nick']},
 avatar:{...obj({avatar:str(30)}),required:['avatar']},'buy-avatar':{...obj({avatar:str(30)}),required:['avatar']},
 skin:{...obj({symbol:str(20),skin:str(30)}),required:['symbol','skin']},'buy-skin':{...obj({symbol:str(20),skin:str(30)}),required:['symbol','skin']},
 'buy-case':{...obj({case:str(30)}),required:['case']},'open-case':{...obj({case:str(30)}),required:['case']},
 'recovery-code':obj({}),logout:obj({}),'delete-account':{...obj({confirm:{const:true}}),required:['confirm']},
 report:{...obj({target:str(),reason:str(500)}),required:['target','reason']},
 block:{...obj({target:str()}),required:['target']},unblock:{...obj({target:str()}),required:['target']}
};
export const registerSchema={...obj({nick:str(20)}),required:['nick']};
export const recoverSchema={...obj({code:str(40)}),required:['code']};
