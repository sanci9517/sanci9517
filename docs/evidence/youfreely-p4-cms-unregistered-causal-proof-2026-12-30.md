# Unregistered local CMS causal proof (Markdown mirror, not migration registry)

No SQL, executable manifest, runtime/test source or metrics are introduced by this docs-only change. Eight proposals are exact in frozen integrated tree 9fb26adc72efbf8ebdec0884b5867def6b473279; ninth separate local prerequisite in 88c628615c80295eea71aba36f4b5786149c7335. P4 all OFF, no production approval/registration.

| Sequence | Local proposal (file basename) | SHA256 | Local marker | Profile pins |
|---:|---|---|---|---:|
| 1 | `youfreely-p4-cms-catalog-storage-proposal.sql` | `3708b86f3cafa65d81e1cb2c83392e8e7439cc44d652a960c13c76062145ac7d` | `LOCAL_P4_CMS_CATALOG_STORAGE_REVIEW_ONLY` | 5 |
| 2 | `youfreely-p4-cms-binding-storage-proposal.sql` | `13a53ba3990e2c796784d1bb5704f83a126994203cd75f5c359fe3eda3bb1acd` | `LOCAL_P4_CMS_BINDING_STORAGE_REVIEW_ONLY` | 4 |
| 3 | `youfreely-p4-cms-binding-admission-proposal.sql` | `e1e3188e9515479b59dc9ce827bd68be13507b99282db6acf8084b55dd6d37e2` | `LOCAL_P4_CMS_BINDING_ADMISSION_REVIEW_ONLY` | 15 |
| 4 | `youfreely-p4-cms-binding-reactivation-intent-proposal.sql` | `ab924aa4b2c68f98041fb39c8056a810ed17c7a2f07e1c11b844b70f8439d9ba` | `LOCAL_P4_CMS_REACTIVATION_INTENT_REVIEW_ONLY` | 6 |
| 5 | `youfreely-p4-cms-first-publication-reader-proposal.sql` | `06fb772e849c734663f0670dcd5397b48c031a90cc4555623c981f93087ce5d5` | `LOCAL_P4_CMS_FIRST_PUBLICATION_INTENT_REVIEW_ONLY` | 15 |
| 6 | `youfreely-p4-cms-static-origin-intent-proposal.sql` | `857008458bc753e7b6820c01bc3a5f9cb21f86b56f3010399b968d27bbeeb0d8` | `LOCAL_P4_CMS_STATIC_ORIGIN_INTENT_REVIEW_ONLY` | 11 |
| 7 | `youfreely-p4-cms-static-origin-publication-intent-proposal.sql` | `28972c8f10516b64d19b27d31f63ccd90bbe457e32674b4f20d1799ad65bfc42` | `LOCAL_P4_CMS_STATIC_ORIGIN_PUBLICATION_INTENT_REVIEW_ONLY` | 12 |
| 8 | `youfreely-p4-cms-static-origin-withdrawal-intent-proposal.sql` | `944bf36e262d95a037f35b2be60307e3463374479685165f803387faf648bcba` | `LOCAL_P4_CMS_STATIC_ORIGIN_WITHDRAWAL_INTENT_REVIEW_ONLY` | 9 |

Superseded local proposals:
- `youfreely-p4-cms-binding-reactivation-fence-proposal.sql` SHA256 `a75f6fb9b27f376f5b0ba032ecb3b0f89361d852b00322384a9b82333f848c0d` — never apply.
- `youfreely-p4-cms-first-publication-intent-proposal.sql` SHA256 `dd20ab6e2802ce850ba0dd3b63d4bbbc9e4cbec40ff17f2c2e9bf57e6ba86610` — never apply.
- `youfreely-p4-cms-static-origin-freeze-proposal.sql` SHA256 `e94a453e1ddadac6a512dfe3ceac7e12b7e1b81a23238c43b2fb4bb66ea7a950` — never apply.

- Superseded earlier withdrawal draft SHA256 `b363af8f282b6d7c33f5086447d2038faf1ceafc494eea2ffbfe4307ee95c017` — corrected sequence 8 only.

## Separate ninth proposal

- Local path `youfreely-p4-cms-static-origin-reactivation-intent-proposal.sql`, SHA256 `1d8ba292d4be138a2fc22ec1671fcf120aa593f32915282013e47db58ee6df83`, marker `LOCAL_P4_CMS_STATIC_ORIGIN_REACTIVATION_INTENT_REVIEW_ONLY`. Separate review-only after exact sequence8; earlier local draft `bc0acfa2d8933a70586017e073ed2f0f55718e1e357f290375b1cdf162d8401d` superseded. Pin evidence SHA256 `02e41b3d006e18f7bc169327335eff5b86861f79f8a6c51674d6fceb06a14a3c`.

| Replaced old schema object | Old SHA256 |
|---|---|
| `editor_cms_reactivation_requires_intent` | `d7823779918ed438d1be40b2d9245c2d0474188650cb962ef1d7550fc163aaf7` |
| `editor_cms_static_origin_page_guard` | `7f3bf3b8ae241812ac11563587a5d1c1e40b9773771e2938eb8258240db02365` |

| New exact schema object (9 added, 2 replaced) | SHA256 |
|---|---|
| `editor_cms_reactivation_requires_intent` | `0b4591abfd0d373b89403feb1ab4d785331db6f49318c8cc680094ebef863669` |
| `editor_cms_static_origin_page_guard` | `c2dbd03684f5dac1fcfd26c6e381daf41dee0fc5bf2a74ef5157ba37bd9c3c0a` |
| `editor_cms_static_origin_reactivation_apply` | `390b1594887a1925bf00ba3d8b9ef2a65281eb40fe85e3b00bb2741216ccc4ba` |
| `editor_cms_static_origin_reactivation_audit_guard` | `01c06f83e97d2a63d6ac049606859d72f0af3a6d32d0246b796d8110e1950d24` |
| `editor_cms_static_origin_reactivation_audit_no_delete` | `c7669aa5187b909edf8733cb2487e8392d62291fbcebc1042ebe32b32a75f99d` |
| `editor_cms_static_origin_reactivation_audit_no_replace` | `8c69d5ef99506a74fd7780a27a3171240f1128859056fcff24a2014639e799b9` |
| `editor_cms_static_origin_reactivation_audit_no_update` | `72fe3f0032ab897fffc3605701883e26dc383befaea4020b9f627cf57755b0a5` |
| `editor_cms_static_origin_reactivation_intent_guard` | `cb6e238ffb4f318e17bce4a34715a7e63544e451ffefd9a87f75ea9e73c0bdbb` |
| `editor_cms_static_origin_reactivation_intents` | `154843c82a29f4b617436d96cab21b0e0841cdf0a96030726b5664ff4df9ae6d` |
| `editor_cms_static_origin_reactivation_no_delete` | `179e92f9822cf650208043c80651bc33984273b2f638259f1ec85a8ce1e5c79b` |
| `editor_cms_static_origin_reactivation_no_update` | `a2376581d4f89001df6fad75d1ea93918e03a47d67fc599b325619f868a0abd8` |

All exact source/SQL/schema copies remain in isolated local candidates. Reader/freeze and separate authenticated review/writer/UI for ninth profile, replacement and repeated lifecycle, all-ingress/retention, production backup/registration and read-budget acceptance remain OPEN. Do not treat this Markdown mirror as an executable migration or activation permission.
