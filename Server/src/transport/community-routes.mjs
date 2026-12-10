import {communityView,playerCard,messages,reactions} from '../services/community.mjs';
export function communityRoutes(app,prefix,pool,auth){
 const string=(maxLength=128)=>({type:'string',minLength:1,maxLength});
 app.get(prefix+'/community',{preHandler:auth},req=>communityView(pool,req.user.profile_id));
 app.get(prefix+'/players/:publicId',{preHandler:auth,schema:{params:{type:'object',required:['publicId'],properties:{publicId:{type:'string',pattern:'^[1-9][0-9]{8}$'}}}}},req=>playerCard(pool,req.user.profile_id,req.params.publicId));
 app.get(prefix+'/messages',{preHandler:auth,schema:{querystring:{type:'object',additionalProperties:false,required:['target'],properties:{target:string(),before:{type:'string',pattern:'^[1-9][0-9]{0,18}$'}}}}},req=>messages(pool,req.user.profile_id,req.query.target,req.query.before));
 app.get(prefix+'/reactions',{preHandler:auth,schema:{querystring:{type:'object',additionalProperties:false,required:['matchId'],properties:{matchId:string()}}}},req=>reactions(pool,req.user.profile_id,req.query.matchId));
}
