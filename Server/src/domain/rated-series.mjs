export function beginRatedSeries(s,vs){
 if(s.mode!=='trial'||s.series)return;
 s.series={id:s.id,round:1,total:5,score:[0,0],ready:[],deadline:null,closed:false};
 for(const v of vs)v.d.trialRun=[];
}
export function endRatedSeries(s,reason){
 if(!s.series)return;
 s.series.closed=true;s.series.deadline=null;
 if(reason)s.series.reason=reason;
}
export function completeRatedRound(s,now,method){
 if(!s.series)return;
 if(method!=='normal'||s.started===null){endRatedSeries(s,'Серия прервана: раунд не доигран');return;}
 s.series.score[s.g.winner]++;
 s.series.ready=[];
 if(s.series.round>=s.series.total)endRatedSeries(s);
 else s.series.deadline=now+90000;
}
