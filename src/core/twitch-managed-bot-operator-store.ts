/** Candidate D1 adapter for the platform-only 0055 singleton grant table.
 * No table creation, migration, tenant API or activation from runtime.
 */
import type { Env } from "../types/env.ts";
import { isManagedBotGrantRow } from "./twitch-managed-bot-renewal.ts";
import type { ManagedBotGrantStore,ManagedBotGrantRow } from "./twitch-managed-bot-renewal.ts";

const COLUMN_ALIASES="generation,revision,status,client_id AS clientId,bot_user_id AS botUserId,verified_at AS verifiedAt,expires_at AS expiresAt,next_validation_due_at AS nextValidationDueAt,ciphertext,iv";
const TABLE="twitch_managed_bot_operator_grant";
export function createManagedBotOperatorGrantStore(db:Env["DB"]):ManagedBotGrantStore {
  return {
    async read(){
      const row=await db.prepare(`SELECT ${COLUMN_ALIASES} FROM ${TABLE} WHERE id=1`).first<ManagedBotGrantRow>();
      if(row!==null&&!isManagedBotGrantRow(row))throw Error("INVALID_MANAGED_BOT_GRANT");
      return row;
    },
    async compareAndSwap(expectedRevision,replacement){
      const r=replacement;
      if(!isManagedBotGrantRow(r))throw Error("INVALID_MANAGED_BOT_GRANT");
      const values=[r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv] as const;
      if(expectedRevision===null){
        if(r.generation!==1||r.revision!==1||r.status!=="ready")return false;
        const result=await db.prepare(`INSERT INTO ${TABLE}(id,generation,revision,status,client_id,bot_user_id,verified_at,expires_at,next_validation_due_at,ciphertext,iv) VALUES (1,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`).bind(...values).run();
        if(!result.success)throw Error("MANAGED_BOT_STORAGE_UNCERTAIN");
        return result.meta.changes===1;
      }
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1||r.revision!==expectedRevision+1)return false;
      // Generation rollover is the only path replacing ciphertext. Same
      // generation transitions keep the exact verified account and pair.
      // No automatic refreshing->ready rollback to the old generation.
      const result=await db.prepare(`UPDATE ${TABLE} SET generation=?,revision=?,status=?,client_id=?,bot_user_id=?,verified_at=?,expires_at=?,next_validation_due_at=?,ciphertext=?,iv=?
        WHERE id=1 AND revision=? AND client_id=? AND bot_user_id=? AND (
          (generation=? AND verified_at=? AND expires_at=? AND next_validation_due_at=? AND ciphertext=? AND iv=?
            AND ((status='ready' AND ?='refreshing') OR (status='refreshing' AND ? IN ('uncertain','reauthorization_required'))))
          OR (generation=?-1 AND ?='ready' AND verified_at<=? AND status IN ('ready','refreshing','uncertain','reauthorization_required'))
        )`).bind(...values,expectedRevision,r.clientId,r.botUserId,r.generation,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv,r.status,r.status,r.generation,r.status,r.verifiedAt).run();
      if(!result.success)throw Error("MANAGED_BOT_STORAGE_UNCERTAIN");
      return result.meta.changes===1;
    }
  };
}
