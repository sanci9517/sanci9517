import {error, ok} from '../../core/response';
import {readAuthJson} from '../../core/auth/auth-route-context';
import {validScheduleArtworkId} from '../../core/schedule-artwork';
import type {Env} from '../../types/env';

export async function creatorSchedulePublication(request:Request,env:Env,siteId:string,userId:string,fence:{sql:string;args:string[]}){
 const body=await readAuthJson(request,512);
 if(!body||Object.keys(body).length!==2||!validScheduleArtworkId(body.id)||typeof body.publish!=='boolean')return error('INVALID_SCHEDULE_PUBLICATION',400);
 const id=body.id;
 const key='schedule-publication:'+siteId+':'+id;
 const write=body.publish
  ?env.DB.prepare(`INSERT INTO site_settings(key,value_json,updated_at)
    SELECT ?,json_object('title',title,'platform',platform,'startsAt',starts_at,'endsAt',ends_at,'status',status,'url',url),CURRENT_TIMESTAMP
    FROM schedule_items WHERE id=? AND site_id=? AND ${fence.sql}
    ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP`).bind(key,id,siteId,...fence.args)
  :env.DB.prepare(`DELETE FROM site_settings WHERE key=? AND ${fence.sql}`).bind(key,...fence.args);
 const [result]=await env.DB.batch([write,env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
   SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),userId,body.publish?'schedule.publish':'schedule.unpublish','schedule_item',id,JSON.stringify({siteId}))]);
 if(!await env.DB.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first())return error('CREATOR_ACCESS_DENIED',403);
 if(body.publish&&result.meta.changes!==1)return error('SCHEDULE_ITEM_NOT_FOUND',404);
 return ok({id,published:body.publish});
}
