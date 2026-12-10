import catalog from '../../Server/content/catalog.json' with {type:'json'};
export const AVATARS=catalog.records.filter(r=>r.category==='avatar').map(r=>[r.key,r.payload.emoji,r.payload.name]);
export const FREE_AVATARS=AVATARS.filter(([id])=>!['thunderlion','firec'].includes(id));
export function validAvatar(value){return AVATARS.some(a=>a[0]===value);}
export function avatar(value){if(value==='firec')return '<img class="player-avatar avatar-firec" src="/fire-c.png" alt="Огненная C">';if(value==='thunderlion')return '<img class="player-avatar avatar-thunderlion" src="/thunder-lion.png" alt="Лев с молнией">';const a=AVATARS.find(a=>a[0]===value)??AVATARS[0];return `<span class="player-avatar avatar-${a[0]}" role="img" aria-label="${a[2]}">${a[1]}${a[0]==='thunderlion'?'<span class="avatar-lightning" aria-hidden="true">⚡</span>':''}</span>`;}
