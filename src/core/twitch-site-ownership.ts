import type { Env } from "../types/env.ts";

export type OwnedTwitchConnection = {
  id: string;
  broadcasterId: string;
  broadcasterLogin: string;
  status: string;
};

export async function getOwnedTwitchConnection(
  env: Env,
  siteId: string,
  _userId: string
): Promise<OwnedTwitchConnection | null> {
  return env.DB.prepare(
    "SELECT id,broadcaster_id AS broadcasterId,broadcaster_login AS broadcasterLogin,status " +
    "FROM site_twitch_connections WHERE id IS NOT NULL AND site_id=? " +
    "ORDER BY updated_at DESC LIMIT 1"
  ).bind(siteId).first<OwnedTwitchConnection>();
}

export async function assertTwitchConnectionOwnership(
  env: Env,
  siteId: string,
  _userId: string,
  connectionId: string
): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT id FROM site_twitch_connections WHERE id=? AND site_id=? LIMIT 1"
  ).bind(connectionId, siteId).first<{ id: string }>();
  return Boolean(row);
}
