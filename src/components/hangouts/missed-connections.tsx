"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ReportSheet } from "@/components/social/report-sheet";

type Data = {
  canPost: boolean;
  mine: {
    id: string;
    body: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | "REMOVED" | "EXPIRED";
    replies: {
      id: string;
      status: "PENDING" | "ACCEPTED" | "DISMISSED";
      person: { userId: string; displayName: string; photoUrl: string | null };
    }[];
  } | null;
  posts: { id: string; body: string; createdAt: string; myReply: string | null }[];
};

const MINE_STATUS: Record<NonNullable<Data["mine"]>["status"], string> = {
  PENDING: "Waiting for review. Only attendees will see it, and only once a moderator approves.",
  APPROVED: "Live for attendees of this hangout.",
  REJECTED: "Not approved. It may have identified someone or broken the guidelines.",
  REMOVED: "Removed by a moderator.",
  EXPIRED: "Expired.",
};

/** Shown on a hangout page to its accepted attendees only (the API refuses everyone else). */
export function MissedConnections({ hangoutId }: { hangoutId: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const key = ["missed-connections", hangoutId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<Data>(`/api/hangouts/${hangoutId}/missed-connections`),
    retry: false,
  });
  const [body, setBody] = useState("");
  const [report, setReport] = useState<string | null>(null);
  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast(ok, "success");
      qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    }
  }
  if (q.isLoading || q.error || !q.data) return null;
  const d = q.data;
  if (!d.canPost && !d.mine && !d.posts.length) return null;
  return (
    <section aria-labelledby="mc-title" className="space-y-3">
      <h2 id="mc-title" className="text-ink-2 text-sm font-semibold">
        Missed connections
      </h2>
      <p className="text-ink-2 text-sm">
        Met someone here and didn&apos;t swap details? Post a short, anonymous note for the people
        who came. Describe the moment, not the person: no names, looks, clothes or contact details.
      </p>
      {d.posts.map((p) => (
        <article key={p.id} className="bg-surface shadow-soft rounded-paper p-4">
          <p className="whitespace-pre-wrap">“{p.body}”</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {p.myReply === "PENDING" ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  run(
                    () => api(`/api/missed-connections/${p.id}/withdraw`, { body: {} }),
                    "Withdrawn",
                  )
                }
              >
                Withdraw “that might be me”
              </Button>
            ) : p.myReply === "ACCEPTED" ? (
              <span className="text-ink-2 text-sm">You&apos;re connected. Check Chats.</span>
            ) : p.myReply ? null : (
              <Button
                size="sm"
                variant="hangout"
                onClick={() =>
                  run(
                    () => api(`/api/missed-connections/${p.id}/reply`, { body: {} }),
                    "Sent. Only the person who posted will see it was you.",
                  )
                }
              >
                That might be me
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setReport(p.id)}>
              Report
            </Button>
          </div>
        </article>
      ))}
      {d.mine ? (
        <article className="bg-surface shadow-soft rounded-paper p-4">
          <p className="text-ink-3 text-xs font-semibold">Your post</p>
          <p className="mt-1 whitespace-pre-wrap">“{d.mine.body}”</p>
          <p className="text-ink-2 mt-2 text-sm">{MINE_STATUS[d.mine.status]}</p>
          {d.mine.replies.length ? (
            <ul className="mt-3 space-y-2">
              {d.mine.replies.map((r) => (
                <li key={r.id} className="flex items-center gap-3">
                  {r.person.photoUrl ? (
                    <img
                      src={r.person.photoUrl}
                      alt=""
                      className="size-10 rounded-full object-cover"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {r.person.displayName} thinks it might be them
                  </span>
                  {r.status === "PENDING" ? (
                    <>
                      <Button
                        size="sm"
                        variant="hangout"
                        onClick={() =>
                          run(
                            () => api(`/api/missed-connections/${r.id}/accept`, { body: {} }),
                            "Connected. Say hi in Chats",
                          )
                        }
                      >
                        Connect
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          run(
                            () => api(`/api/missed-connections/${r.id}/dismiss`, { body: {} }),
                            "Dismissed. They aren't told.",
                          )
                        }
                      >
                        Not them
                      </Button>
                    </>
                  ) : (
                    <Link href="/chats" className="text-pen text-sm font-medium">
                      Chat
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="mt-2"
            onClick={async () => {
              if (await confirm({ title: "Delete your post?", action: "Delete", danger: true }))
                await run(
                  () => api(`/api/missed-connections/${d.mine!.id}/delete`, { body: {} }),
                  "Deleted",
                );
            }}
          >
            Delete post
          </Button>
        </article>
      ) : d.canPost ? (
        <div className="space-y-2">
          <Field
            label="Post a missed connection"
            hint="Reviewed by a moderator before anyone sees it. Shown anonymously to people who attended."
          >
            {(p) => (
              <Textarea
                {...p}
                maxLength={280}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="e.g. We talked about that chess opening at the end and I never caught your name."
              />
            )}
          </Field>
          <Button
            variant="hangout"
            disabled={body.trim().length < 10}
            onClick={() =>
              run(async () => {
                await api(`/api/hangouts/${hangoutId}/missed-connections`, { body: { body } });
                setBody("");
              }, "Sent for review")
            }
          >
            Submit for review
          </Button>
        </div>
      ) : null}
      {report ? (
        <ReportSheet
          open
          onOpenChange={(o) => (o ? null : setReport(null))}
          targetType="MISSED_CONNECTION"
          targetId={report}
          onDone={() => setReport(null)}
        />
      ) : null}
    </section>
  );
}
