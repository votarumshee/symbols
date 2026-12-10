export async function leaderboard(c,id){
 const r=await c.query(`WITH ranked AS (
 SELECT v.profile_id id,p.nick,v.data->'rank' rank,coalesce(v.data->'xp','0'::jsonb) xp,
 (row_number() OVER (ORDER BY coalesce((v.data->'rank'->>'index')::int,-1) DESC,
 coalesce((v.data->>'xp')::numeric,0) DESC,v.profile_id))::text place
 FROM vaults v JOIN profiles p ON p.id=v.profile_id
 WHERE NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=$1 AND b.target=v.profile_id) OR (b.target=$1 AND b.owner=v.profile_id)))
 SELECT jsonb_build_object('players',(SELECT coalesce(jsonb_agg(t ORDER BY t.place::bigint),'[]') FROM (SELECT * FROM ranked ORDER BY place::bigint LIMIT 100)t),
 'self',(SELECT to_jsonb(ranked) FROM ranked WHERE id=$1)) board`,[id]);
 return r.rows[0].board;
}
