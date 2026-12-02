import "server-only";
import { EventEmitter } from "node:events";
// Server-side Ably SDK. Accounts on MAU pricing reject the legacy `ably` package (error 40168);
// server traffic through this package is exempt from MAU counting when using the API key.
import { createHttpClient, type PubSubHttpClient } from "@ably/pubsub-server";
import { env } from "@/lib/env";
import { userChannel, type RealtimeEvent } from "./events";

export interface RealtimeAdapter {
  readonly name: "ably" | "dev";
  publish(userIds: string[], event: RealtimeEvent): Promise<void>;
  /** Token material for the browser, scoped to subscribe on the caller's own channel only. */
  clientToken(
    userId: string,
  ): Promise<{ provider: "ably"; tokenRequest: unknown } | { provider: "dev"; streamUrl: string }>;
}

let ablyRest: PubSubHttpClient | undefined;
const ablyAdapter: RealtimeAdapter = {
  name: "ably",
  async publish(userIds, event) {
    ablyRest ??= createHttpClient({ key: env().ABLY_API_KEY! });
    await Promise.all(
      userIds.map((id) => ablyRest!.channels.get(userChannel(id)).publish(event.type, event)),
    );
  },
  async clientToken(userId) {
    ablyRest ??= createHttpClient({ key: env().ABLY_API_KEY! });
    // Device tokens carry the member's id as clientId (required for device connections on MAU
    // accounts) and may only subscribe to that member's own channel.
    const tokenRequest = await ablyRest.auth.createTokenRequest({
      clientId: userId,
      capability: { [userChannel(userId)]: ["subscribe"] },
      ttl: 30 * 60 * 1000,
    });
    return { provider: "ably", tokenRequest };
  },
};

// LOCAL DEVELOPMENT SUBSTITUTE: in-process event bus + SSE. Single server instance only.
const g = globalThis as unknown as { __flamesBus?: EventEmitter };
export function devBus() {
  g.__flamesBus ??= new EventEmitter().setMaxListeners(1000);
  return g.__flamesBus;
}
const devAdapter: RealtimeAdapter = {
  name: "dev",
  async publish(userIds, event) {
    for (const id of userIds) devBus().emit(userChannel(id), event);
  },
  async clientToken() {
    return { provider: "dev", streamUrl: "/api/realtime/dev-stream" };
  },
};

export function realtime(): RealtimeAdapter {
  return env().REALTIME_PROVIDER === "ably" ? ablyAdapter : devAdapter;
}
