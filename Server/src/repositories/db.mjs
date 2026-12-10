import pg from 'pg';
export function createPool(cfg){const pool=new pg.Pool({connectionString:cfg.databaseUrl,max:cfg.poolMax??10,connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:10000,application_name:'symbols-v3'});pool.errorCount=0;pool.on('error',e=>{pool.errorCount++;pool.lastErrorCode=e.code??'POOL_ERROR';});return pool;}
export async function transaction(pool,fn,{readOnly=false}={}){
 const c=await pool.connect();
 try{await c.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN');await c.query("SET LOCAL lock_timeout='5s'");const value=await fn(c);await c.query('COMMIT');return value;}
 catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export const one=async(c,sql,args=[])=>(await c.query(sql,args)).rows[0]??null;
export async function lockVaults(c,ids){
 const rows=(await c.query('SELECT v.*,p.public_id FROM vaults v JOIN player_directory p ON p.profile_id=v.profile_id WHERE v.profile_id=ANY($1::text[]) ORDER BY v.profile_id FOR UPDATE OF v',[Array.from(new Set(ids))])).rows;
 if(rows.length!==new Set(ids).size)throw Error('Аккаунт недоступен');
 return rows.map(r=>({...r,d:r.data,before:structuredClone(r.data)}));
}
