"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api } from "@/lib/client/api";
import type { RealtimeEvent } from "@/lib/realtime/events";
import type { TokenRequest } from "@ably/pubsub-device";

type Token = { provider: "dev"; streamUrl: string } | { provider: "ably"; tokenRequest: unknown };
type Listener = (e: RealtimeEvent) => void;
const listeners = new Set<Listener>();
export function onRealtime(l: Listener) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/**
 * Subscribes to the member's own channel. Events are ids only; we invalidate queries and let
 * the API (with its authorization) return content. On reconnect, everything is refetched.
 */
export function RealtimeBridge() {
  const qc = useQueryClient();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let closed = false;
    let cleanup = () => {};
    const dispatch = (e: RealtimeEvent) => {
      listeners.forEach((l) => l(e));
      if (e.type === "message.created" || e.type === "message.updated") {
        qc.invalidateQueries({ queryKey: ["messages", e.conversationId] });
        qc.invalidateQueries({ queryKey: ["conversations"] });
      } else if (e.type === "conversation.updated") {
        qc.invalidateQueries({ queryKey: ["conversation", e.conversationId] });
        qc.invalidateQueries({ queryKey: ["conversations"] });
      } else if (e.type === "notification") {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["likes"] });
        qc.invalidateQueries({ queryKey: ["friend-requests"] });
      } else if (e.type === "match.created") {
        qc.invalidateQueries({ queryKey: ["reveals"] });
        qc.invalidateQueries({ queryKey: ["matches"] });
      }
    };
    (async () => {
      try {
        const token = await api<Token>("/api/realtime/token");
        if (closed) return;
        if (token.provider === "dev") {
          const es = new EventSource(token.streamUrl);
          es.onmessage = (m) => dispatch(JSON.parse(m.data) as RealtimeEvent);
          es.onopen = () => qc.invalidateQueries(); // catch up after (re)connect
          cleanup = () => es.close();
        } else {
          // Device SDK: the browser is an end-user device (counted as a monthly active user).
          const { createClient } = await import("@ably/pubsub-device");
          const client = createClient({
            authCallback: async (_params, cb) => {
              try {
                const t = await api<{ tokenRequest: TokenRequest }>("/api/realtime/token");
                cb(null, t.tokenRequest);
              } catch (err) {
                cb(String(err), null);
              }
            },
          });
          const me = (token.tokenRequest as { clientId?: string }).clientId;
          const ch = client.channels.get(`user:${me}`);
          await ch.subscribe((msg) => dispatch(msg.data as RealtimeEvent));
          client.connection.on("connected", () => qc.invalidateQueries());
          cleanup = () => client.close();
        }
      } catch {
        // Realtime is an enhancement; polling via query refetch still works.
      }
    })();
    return () => {
      closed = true;
      cleanup();
      started.current = false;
    };
  }, [qc]);
  return null;
}
