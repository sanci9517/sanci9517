/** Exact local SQLite definitions used solely to validate a later independently
 * observed, owner-approved production schema proof. These are not evidence of
 * production migration, and this verifier cannot access D1 or change flags. */
const expected = {
  "0088_community_quote_library.sql": {
    "migrationSha256": "4b8d7fb6ee109afc0a730476b513783dd8b60b8b70daef76b9d9157dbec75f28",
    "objects": [
      {
        "type": "trigger",
        "name": "community_quote_create_guard",
        "definitionHash": "b325dbfa8de529d05215b0857fb0743c8824b38d25e7c2161c5cce4c9f865460"
      },
      {
        "type": "trigger",
        "name": "community_quote_insert_quota",
        "definitionHash": "cb345cef8797b32fc7a862ffe3ea712c5a850633bea847b3871ce493e3b600bf"
      },
      {
        "type": "table",
        "name": "community_quote_library",
        "definitionHash": "4eb040b35a95de457a9ac82948ecadd9b020cb9c030eb0e34ef66c926c908293"
      },
      {
        "type": "table",
        "name": "community_quote_quota",
        "definitionHash": "af2610aef92deed032df8e5f3674e7764dd1798a6e61290a8a38860bc633ef37"
      },
      {
        "type": "trigger",
        "name": "community_quote_update_guard",
        "definitionHash": "b078e77346fcdad53c679cd53e22382f1c605541ac19e0f942a4a4b29e94b9cf"
      },
      {
        "type": "trigger",
        "name": "community_quote_update_quota",
        "definitionHash": "67f3497081dc73ce15561bf8d06e7ddcf9161a6fb678d21b26a5a8de9cd3d148"
      }
    ]
  },
  "0089_community_point_drop_drafts.sql": {
    "migrationSha256": "31c4c82459d0ac4bae8c727d9ac1b0266974e8319c5b795a14cf9aff861a7fcc",
    "objects": [
      {
        "type": "trigger",
        "name": "community_point_drop_draft_create_guard",
        "definitionHash": "96cd82b7b4bc5eb152ecdceaf55faf41026aa8170ccef2fe240987bfd693841b"
      },
      {
        "type": "trigger",
        "name": "community_point_drop_draft_insert_quota",
        "definitionHash": "9468f75fd729054129bcf11a109e9fde628cded1d6ca08934588a7656fa358bf"
      },
      {
        "type": "table",
        "name": "community_point_drop_draft_quota",
        "definitionHash": "b8117d8373c25041586e3c9a5cfcbf06726320a18554fe3702026b131c5a9e77"
      },
      {
        "type": "trigger",
        "name": "community_point_drop_draft_update_guard",
        "definitionHash": "0fc9f7b576351c3ec2983d708b35474632a843574040e3cc21670174963844df"
      },
      {
        "type": "trigger",
        "name": "community_point_drop_draft_update_quota",
        "definitionHash": "394dd997ed87a5e1a9f94efd95f4cec7e8aa2ffa27171bec2218dcb40d721bfe"
      },
      {
        "type": "table",
        "name": "community_point_drop_drafts",
        "definitionHash": "2aad37081764c363fde8396902181f88a419bc63b71a30ad548c1bee73a691de"
      }
    ]
  },
  "0101_community_quiz_drafts.sql": {
    "migrationSha256": "c9f815bcae656dee3869622d1cd67f2e5d94d12f076d383b2057315d78f17b0a",
    "objects": [
      {
        "type": "index",
        "name": "community_quiz_draft_global_time",
        "definitionHash": "8abb4d85e5af6f3cf26d56c74fdce1d6103a8344f1f30063ec538a42a3e4cbf9"
      },
      {
        "type": "trigger",
        "name": "community_quiz_draft_immutable_delete",
        "definitionHash": "65b2e86b5679aab2fc58c09b6b58d13bb63b1300212d7eb4869b7dcf64f23d6d"
      },
      {
        "type": "trigger",
        "name": "community_quiz_draft_immutable_update",
        "definitionHash": "820971525ec402d449348964d71f131e90fcae51df7c225fb8714139e7226ba8"
      },
      {
        "type": "table",
        "name": "community_quiz_draft_revisions",
        "definitionHash": "3fc1139f10ca2500d72a7cc48bf06c1c8edb00b8e769d3922354e521e3053436"
      },
      {
        "type": "index",
        "name": "community_quiz_draft_site_time",
        "definitionHash": "6c7d76241d1ef6a0008a4711818c2dd38f5de27e8bea947d601b67ec428b3072"
      },
      {
        "type": "trigger",
        "name": "community_quiz_draft_transition",
        "definitionHash": "1d76b16abfe4b05e714bccd542b7d1ff95f4d30c7d8db54e2288e6cffece1dbd"
      }
    ]
  },
  "0110_community_poll_drafts.sql": {
    "migrationSha256": "05b6e63daf696fd3bfb296ed0e1cdea9115875228bdb8ba388827f06781eadce",
    "objects": [
      {
        "type": "index",
        "name": "community_poll_draft_global_time",
        "definitionHash": "bff680a47532b9f6a0941b45c380b64f8ebecd8d5825d6f0a77abb40b67e168f"
      },
      {
        "type": "trigger",
        "name": "community_poll_draft_immutable_delete",
        "definitionHash": "05b7e23449aad87aec5b25b894b9a68826a8f7daf022d8cd218cdcf444fc1a8a"
      },
      {
        "type": "trigger",
        "name": "community_poll_draft_immutable_update",
        "definitionHash": "730202e8b2598d750b3d8068cfbd118de8a840327a630dd8f1ab87ac6b37283b"
      },
      {
        "type": "table",
        "name": "community_poll_draft_revisions",
        "definitionHash": "e573383a35ea9c5806d39c904101d86e40af74ce049f337e12976dcf904c0789"
      },
      {
        "type": "index",
        "name": "community_poll_draft_site_time",
        "definitionHash": "887d50a482a6cdc07b16e8948ddd9f4a8e4adc9771156f44bda61e59ca79f701"
      },
      {
        "type": "trigger",
        "name": "community_poll_draft_transition",
        "definitionHash": "69ac001efc3d106483264278fb47e8014995ca7194e9ea3e56809ac167373d42"
      }
    ]
  },
  "0115_community_visual_choice_audit.sql": {
    "migrationSha256": "16dc60ce2d0051af16fa4e198a493f0b6a8f91b0254d96ad693392396bcdccd6",
    "objects": [
      {
        "type": "table",
        "name": "community_visual_choice_audit",
        "definitionHash": "53f8627f16b0e655dd95d02d143d9d274d7e5186bc662f7ee89e545374e9d9d5"
      },
      {
        "type": "index",
        "name": "community_visual_choice_global_time",
        "definitionHash": "0ba1e0e178ae76ed83b06e9cb70ffacdfef2ad108e7cb820ca52c69c1c89f576"
      },
      {
        "type": "trigger",
        "name": "community_visual_choice_guard",
        "definitionHash": "e9b131353909bb771ab0f097ae179a32c8dec99076a5424333132ec897714c54"
      },
      {
        "type": "trigger",
        "name": "community_visual_choice_immutable_delete",
        "definitionHash": "bc2ea0a7840bcd089b0736966418aaa0cf1e3da1e17fcc812d2f24206f03036f"
      },
      {
        "type": "trigger",
        "name": "community_visual_choice_immutable_update",
        "definitionHash": "1f003196635c1c030d5e58345e04764e694af5b08adcff109d22acf051fa0865"
      },
      {
        "type": "index",
        "name": "community_visual_choice_site_time",
        "definitionHash": "45407400fc82db5ccb74151b23aa5623ef216770bc0c472f5863f47d85d6e44b"
      }
    ]
  },
  "0127_community_tts_profile_drafts.sql": {
    "migrationSha256": "16bd57b1e017a0cdf2931879117e0d08368ebb9ee32f4694ecadb5c48402e98e",
    "objects": [
      {
        "type": "index",
        "name": "community_tts_draft_global_time",
        "definitionHash": "23653d746f255b9ce9a971667deb768eba0776481dbea27e5626d2aa2c1e3716"
      },
      {
        "type": "trigger",
        "name": "community_tts_draft_guard",
        "definitionHash": "801d734cc99f5d4239c8783bfd9ecf5d67f8d4d0fe0ccce91a3fbc06172b6bac"
      },
      {
        "type": "trigger",
        "name": "community_tts_draft_immutable_delete",
        "definitionHash": "7bf39df9529596a70fa0f9df19a130387b01bc92a2a4b1fa9b8a81ea32cbe328"
      },
      {
        "type": "trigger",
        "name": "community_tts_draft_immutable_update",
        "definitionHash": "c8b81821f854c96098a7da14b3f2c59512bd8a4b5ca007554b182bbc5e26b2bd"
      },
      {
        "type": "index",
        "name": "community_tts_draft_site_time",
        "definitionHash": "b2c149d53becd8eb7b15c208bb70cc27d86b8d4de56d55165824158d70f07390"
      },
      {
        "type": "table",
        "name": "community_tts_profile_drafts",
        "definitionHash": "b93f30e5fa679a7123b6cdc8eb5d1566d5586b1f9104b8629fe30123889da053"
      }
    ]
  }
};
export const adminOnlyCommunityStageNames=Object.freeze(Object.keys(expected));
export function expectedAdminOnlyCommunitySchema(name) {
 return Object.hasOwn(expected,name)?structuredClone(expected[name]):null;
}
export function validAdminOnlyCommunityStageProof(name,p) {
 const schema=expectedAdminOnlyCommunitySchema(name);
 if(!schema||!p||typeof p!=="object"||Array.isArray(p))return false;
 const fixed={
  migrationSha256:schema.migrationSha256, schemaObjectsVerified:schema.objects.length,
  ledgerEntriesVerified:1, newRowsAtReadback:0, existingDataUnchanged:true,
  recoveryPointVerified:true,ownerApprovedExactSchema:true,
  privateAdminOnly:true,downstreamRuntimeFlagsAbsent:true,
  secondaryTenantAuthorizationUnchanged:true,newServiceCost:0,
  actualAdminAcceptance:"open"
 };
 if(Object.keys(p).length!==Object.keys(fixed).length+5||!Object.entries(fixed).every(([k,v])=>Object.hasOwn(p,k)&&p[k]===v))return false;
 if(!Array.isArray(p.objects)||p.objects.length!==schema.objects.length||p.objects.some(o=>!o||typeof o!=="object"||Array.isArray(o)||typeof o.name!=="string"))return false;
 const sorted=a=>[...a].sort((a,b)=>a.name.localeCompare(b.name));
 if(!sorted(p.objects).every((o,i)=>{
  const e=sorted(schema.objects)[i];return o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===3&&o.type===e.type&&o.name===e.name&&o.definitionHash===e.definitionHash;
 }))return false;
 return Number.isSafeInteger(p.ledgerBefore)&&p.ledgerBefore>=83&&p.ledgerBefore<10000&&p.ledgerAfter===p.ledgerBefore+1&&Number.isSafeInteger(p.ledgerId)&&p.ledgerId>=p.ledgerAfter&&p.ledgerId<10000&&typeof p.checkedAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(p.checkedAt)&&Number.isFinite(Date.parse(p.checkedAt));
}
