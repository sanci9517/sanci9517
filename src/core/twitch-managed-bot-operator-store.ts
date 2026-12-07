/** Candidate D1 adapter for the platform-only 0055 singleton grant table.
 * No table creation, migration, tenant API or activation from runtime.
 */
import type { Env } from "../types/env.ts";
import { isManagedBotGrantRow,isVerifiedScheduledManagedRefresh,isVerifiedManagedBotRefreshStart,isVerifiedManagedBotProfileChange,isVerifiedManagedBotReadyCandidate,isVerifiedManagedBotRevisionCandidate,isVerifiedManagedBotValidationUpdate } from "./twitch-managed-bot-renewal.ts";
import type { ManagedBotGrantMaintenanceStore,ManagedBotGrantRow } from "./twitch-managed-bot-renewal.ts";

const COLUMN_ALIASES="generation,revision,status,client_id AS clientId,bot_user_id AS botUserId,verified_at AS verifiedAt,expires_at AS expiresAt,next_validation_due_at AS nextValidationDueAt,ciphertext,iv";
const TABLE="twitch_managed_bot_operator_grant";
type AuthorizationFence=()=>Readonly<{sql:string;values:readonly string[]}>;
export function createManagedBotOperatorGrantStore(db:Env["DB"],authorize?:AuthorizationFence):ManagedBotGrantMaintenanceStore {
  const fence=()=>authorize?.()??{sql:"1=1",values:[]};
  return {
    async read(){
      const row=await db.prepare(`SELECT ${COLUMN_ALIASES} FROM ${TABLE} WHERE id=1`).first<ManagedBotGrantRow>();
      if(row!==null&&!isManagedBotGrantRow(row))throw Error("INVALID_MANAGED_BOT_GRANT");
      return row===null?null:Object.freeze(row);
    },
    async compareAndSwapExact(expected,replacement){
      const e=expected,r=replacement;
      if(!isManagedBotGrantRow(e)||!isManagedBotGrantRow(r))throw Error("INVALID_MANAGED_BOT_GRANT");
      if(r.revision!==e.revision+1||r.clientId!==e.clientId||r.botUserId!==e.botUserId)return false;
      const sameGeneration=r.generation===e.generation;
      const samePayload=r.verifiedAt===e.verifiedAt&&r.expiresAt===e.expiresAt&&r.nextValidationDueAt===e.nextValidationDueAt&&r.ciphertext===e.ciphertext&&r.iv===e.iv;
      // Exact-row maintenance is deliberately separate from the generic
      // operator candidate CAS. A successful periodic validation may reseal
      // the same pair/metadata only from ready; no stale-lock takeover.
      const permitted=
        (e.status==="ready"&&sameGeneration&&(
          (r.status==="ready"&&((r.verifiedAt>e.verifiedAt)||(r.verifiedAt===e.verifiedAt&&r.expiresAt===e.expiresAt&&r.nextValidationDueAt<e.nextValidationDueAt))&&r.ciphertext!==e.ciphertext&&isVerifiedManagedBotValidationUpdate(e,r))||
          (samePayload&&(r.status==="refreshing"||r.status==="reauthorization_required"))||
          (r.status==="refreshing"&&r.verifiedAt===e.verifiedAt&&r.expiresAt===e.expiresAt&&r.nextValidationDueAt===e.nextValidationDueAt&&r.ciphertext!==e.ciphertext&&isVerifiedManagedBotRefreshStart(e,r))
        ))||
        // A ready grant can be replaced only by the explicit independently
        // validated profile-change consent candidate, advancing its epoch.
        (e.status==="ready"&&r.generation===e.generation+1&&r.status==="ready"&&r.verifiedAt>=e.verifiedAt&&r.ciphertext!==e.ciphertext&&isVerifiedManagedBotProfileChange(e,r))||
        (e.status==="refreshing"&&(
          (sameGeneration&&samePayload&&(r.status==="uncertain"||r.status==="reauthorization_required"))||
          (r.generation===e.generation+1&&r.status==="ready"&&r.verifiedAt>=e.verifiedAt&&r.ciphertext!==e.ciphertext&&isVerifiedManagedBotReadyCandidate(r,e))||
          // Same-epoch completion is ONLY the module-issued proof from the
          // live scheduled refresh; a copied or fabricated row cannot undo a
          // refreshing/uncertain fence.
          (sameGeneration&&r.status==="ready"&&r.verifiedAt>e.verifiedAt&&r.ciphertext!==e.ciphertext&&isVerifiedScheduledManagedRefresh(e,r))
        ))||
        // Explicit re-consent of a frozen failed grant, never a refreshing
        // lock takeover. Caller must independently verify a new token pair.
        ((e.status==="uncertain"||e.status==="reauthorization_required")&&
          r.generation===e.generation+1&&r.status==="ready"&&r.verifiedAt>=e.verifiedAt&&r.ciphertext!==e.ciphertext&&isVerifiedManagedBotReadyCandidate(r,e));
      if(!permitted)return false;
      const authorization=fence();
      const result=await db.prepare(`UPDATE ${TABLE} SET generation=?,revision=?,status=?,client_id=?,bot_user_id=?,verified_at=?,expires_at=?,next_validation_due_at=?,ciphertext=?,iv=?
        WHERE id=1 AND generation=? AND revision=? AND status=? AND client_id=? AND bot_user_id=? AND verified_at=? AND expires_at=? AND next_validation_due_at=? AND ciphertext=? AND iv=? AND (${authorization.sql})`)
        .bind(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv,
          e.generation,e.revision,e.status,e.clientId,e.botUserId,e.verifiedAt,e.expiresAt,e.nextValidationDueAt,e.ciphertext,e.iv,...authorization.values).run();
      if(!result.success)throw Error("MANAGED_BOT_STORAGE_UNCERTAIN");
      return result.meta.changes===1;
    },
    async compareAndSwap(expectedRevision,replacement){
      const r=replacement;
      if(!isManagedBotGrantRow(r))throw Error("INVALID_MANAGED_BOT_GRANT");
      if(r.status==="ready"&&!isVerifiedManagedBotRevisionCandidate(r,expectedRevision))return false;
      const values=[r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv] as const;
      if(expectedRevision===null){
        if(r.generation!==1||r.revision!==1||r.status!=="ready")return false;
        const authorization=fence();
        const result=await db.prepare(`INSERT INTO ${TABLE}(id,generation,revision,status,client_id,bot_user_id,verified_at,expires_at,next_validation_due_at,ciphertext,iv) SELECT 1,?,?,?,?,?,?,?,?,?,? WHERE ${authorization.sql} ON CONFLICT(id) DO NOTHING`).bind(...values,...authorization.values).run();
        if(!result.success)throw Error("MANAGED_BOT_STORAGE_UNCERTAIN");
        return result.meta.changes===1;
      }
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1||r.revision!==expectedRevision+1)return false;
      // Generation rollover is the only path replacing ciphertext. Same
      // generation transitions keep the exact verified account and pair.
      // No automatic refreshing->ready rollback to the old generation.
      const authorization=fence();
      const result=await db.prepare(`UPDATE ${TABLE} SET generation=?,revision=?,status=?,client_id=?,bot_user_id=?,verified_at=?,expires_at=?,next_validation_due_at=?,ciphertext=?,iv=?
        WHERE id=1 AND revision=? AND client_id=? AND bot_user_id=? AND (
          (generation=? AND verified_at=? AND expires_at=? AND next_validation_due_at=? AND ciphertext=? AND iv=?
            AND ((status='ready' AND ?='refreshing') OR (status='refreshing' AND ? IN ('uncertain','reauthorization_required'))))
          OR (generation=?-1 AND ?='ready' AND verified_at<=? AND status IN ('ready','refreshing','uncertain','reauthorization_required'))
        ) AND (${authorization.sql})`).bind(...values,expectedRevision,r.clientId,r.botUserId,r.generation,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv,r.status,r.status,r.generation,r.status,r.verifiedAt,...authorization.values).run();
      if(!result.success)throw Error("MANAGED_BOT_STORAGE_UNCERTAIN");
      return result.meta.changes===1;
    }
  };
}
