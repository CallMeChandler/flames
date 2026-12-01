/**
 * Realtime events carry identifiers only — never message text, names, crushes or lifestyle data.
 * Clients refetch authorized content from the API after receiving an event.
 */
export type RealtimeEvent =
  | { type: "message.created"; conversationId: string; messageId: string }
  | { type: "message.updated"; conversationId: string; messageId: string }
  | { type: "conversation.updated"; conversationId: string }
  | { type: "typing"; conversationId: string; userId: string }
  | { type: "notification" }
  | { type: "match.created" };

export const userChannel = (userId: string) => `user:${userId}`;
