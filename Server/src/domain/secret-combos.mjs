// Recipes belong to the authoritative match, not to the inventory or client.
export function formSecrets(g,seat){
 if(g.kingHp?.[seat]<=0)return [];
 const side=seat%2,board=g.boards[side],w=g.width,formed=[];
 for(let i=0;i<board.length;i++){
  const piece=board[i];if(!piece||piece.seat!==seat||piece.combo||i%w===0||i%w===w-1)continue;
  let recipe,combo;
  if(piece.type==='arrow'){recipe=[i-1,i+1];combo='crossbow';if(!recipe.every(j=>board[j]?.type==='smile'&&board[j].seat===seat))continue;}
  else if(piece.type==='laser'&&i>=w&&i+w<board.length){recipe=[i-w,i+w,i-1,i+1];combo='mega';if(!recipe.every(j=>board[j]?.type==='electricity'&&board[j].seat===seat))continue;}
  else continue;
  for(const j of recipe)board[j]=null;
  piece.combo=combo;piece.spent=false;
  if(!g.pending.some(p=>p.player===side&&p.index===i))g.pending.push({player:side,index:i,actor:seat});
  formed.push({index:i,combo});
 }
 return formed;
}
