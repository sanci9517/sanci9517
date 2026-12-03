import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import test from "node:test";
import {
  decryptIntegrationToken,
  encryptIntegrationToken,
  hashIntegrationOAuthState
} from "../src/core/integration-crypto.ts";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

test("integration token encryption uses independent IVs and rejects authentication tampering", async () => {
  const secret = "test-only-integration-key-material-123456";
  const token = "sensitive-provider-token-do-not-log";
  const first = await encryptIntegrationToken(secret, token);
  const second = await encryptIntegrationToken(secret, token);

  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, token);
  assert.equal(await decryptIntegrationToken(secret, first.ciphertext, first.iv), token);
  await assert.rejects(() => decryptIntegrationToken(secret, `${first.ciphertext.slice(0, -2)}AA`, first.iv));
  await assert.rejects(() => decryptIntegrationToken("different-test-only-key-material-123456", first.ciphertext, first.iv));
  await assert.rejects(() => encryptIntegrationToken("too-short", token), /INTEGRATIONS_TOKEN_ENCRYPTION_KEY_INVALID/);
});

test("OAuth state is hashed and malformed or weak states are rejected", async () => {
  const state = "A".repeat(43);
  const digest = await hashIntegrationOAuthState(state);
  assert.equal(digest.length, 43);
  assert.equal(await hashIntegrationOAuthState(state), digest);
  assert.notEqual(digest, state);
  for (const invalid of ["", "A".repeat(39), "A".repeat(65), "contains+invalid/chars", "has spaces" ]) {
    await assert.rejects(() => hashIntegrationOAuthState(invalid), /INTEGRATION_OAUTH_STATE_INVALID/);
  }
});
