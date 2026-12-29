"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Textarea, Toggle } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { REPORT_REASONS } from "@/lib/validation/domain";
import { cn } from "@/components/ui/cn";

export function ReportSheet({
  open,
  onOpenChange,
  targetType,
  targetId,
  name,
  evidenceMessageIds = [],
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  targetType:
    "USER" | "MESSAGE" | "HANGOUT" | "PHOTO" | "PROMPT_ANSWER" | "CIRCLE" | "MISSED_CONNECTION";
  targetId: string;
  name?: string;
  evidenceMessageIds?: string[];
  onDone?: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(targetType === "USER" || targetType === "MESSAGE");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await api("/api/reports", {
        body: {
          targetType,
          targetId,
          reason,
          details: details || undefined,
          evidenceMessageIds,
          alsoBlock,
        },
      });
      toast(
        "Thank you. A person on our team will read this. You won't be identified to them.",
        "success",
      );
      onOpenChange(false);
      setReason("");
      setDetails("");
      if (alsoBlock) onDone?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send report", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Report${name ? ` ${name}` : ""}`}
      description="Reports are confidential. If someone is in immediate danger, contact local emergency services."
    >
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Reason" className="grid gap-2">
          {REPORT_REASONS.map((r) => (
            <label
              key={r.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-4 ring-1",
                reason === r.value ? "bg-surface-2 ring-line-strong" : "ring-line",
              )}
            >
              <input
                type="radio"
                name="reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="accent-[var(--marker)]"
              />
              <span className="text-[15px]">{r.label}</span>
            </label>
          ))}
        </div>
        <Field label="Anything else? (optional)">
          {(p) => (
            <Textarea
              {...p}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          )}
        </Field>
        {evidenceMessageIds.length ? (
          <p className="text-ink-2 text-sm">
            {evidenceMessageIds.length} selected message(s) will be shared with moderators as
            evidence.
          </p>
        ) : null}
        {targetType === "USER" || targetType === "MESSAGE" ? (
          <Toggle
            checked={alsoBlock}
            onChange={setAlsoBlock}
            label="Also block"
            description="They won't be told."
          />
        ) : null}
        <Button block size="lg" disabled={!reason} loading={busy} onClick={submit}>
          Send report
        </Button>
      </div>
    </Sheet>
  );
}
