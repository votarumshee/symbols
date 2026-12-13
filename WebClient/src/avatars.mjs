import catalog from '../../Server/content/catalog.json' with {type:'json'};
export const AVATARS=catalog.records.filter(r=>r.category==='avatar').map(r=>[r.key,r.payload.emoji,r.payload.name]);
export const FREE_AVATARS=AVATARS.filter(([id])=>!['thunderlion','firec'].includes(id));
export function validAvatar(value){return AVATARS.some(a=>a[0]===value);}
export function avatar(value){const a=AVATARS.find(a=>a[0]===value)??AVATARS[0],file=a[0]==='firec'?'fire-c.png':a[0]==='thunderlion'?'thunder-lion.png':'avatar-'+a[0]+'.svg';return `<img class="player-avatar avatar-${a[0]}" src="/${file}" alt="${a[2]}">`;}
