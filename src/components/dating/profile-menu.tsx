"use client";
import { DotsThree } from "@phosphor-icons/react";
import { useConfirm } from "@/components/ui/confirm";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { useToast } from "@/components/ui/toast";
import { ReportSheet } from "@/components/social/report-sheet";

/** Per-profile overflow: crush (Spark only), report, block. */
export function ProfileMenu({
  userId,
  name,
  mode,
  onRemoved,
}: {
  userId: string;
  name: string;
  mode: "SPARK" | "CIRCLE";
  onRemoved: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [report, setReport] = useState(false);
  async function crush() {
    try {
      const r = await api<{ status: string }>("/api/crushes", { body: { targetId: userId } });
      toast(
        r.status === "matched"
          ? "It's mutual!"
          : `${name} is on your private crush list. They won't be told.`,
        "success",
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't add", "error");
    }
  }
  async function block() {
    if (
      !(await confirm({
        title: `Block ${name}?`,
        body: "You won't see each other anywhere on FLAMES. They won't be told.",
        action: "Block",
        danger: true,
      }))
    )
      return;
    try {
      await api("/api/blocks", { body: { targetId: userId } });
      toast(`${name} is blocked.`);
      onRemoved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't block", "error");
    }
  }
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          className="tap text-ink bg-surface shadow-soft inline-flex items-center justify-center rounded-full transition-transform duration-150 active:scale-90"
          aria-label={`More options for ${name}`}
        >
          <DotsThree size={26} weight="bold" aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="bg-surface shadow-lift z-50 min-w-52 rounded-2xl p-1.5"
          >
            {mode === "SPARK" ? (
              <DropdownMenu.Item
                onSelect={crush}
                className="data-[highlighted]:bg-surface-2 flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-[15px] outline-none"
              >
                Add to private crush list
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Item
              onSelect={() => setReport(true)}
              className="data-[highlighted]:bg-surface-2 flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-[15px] outline-none"
            >
              Report
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={block}
              className="text-danger-ink data-[highlighted]:bg-surface-2 flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-[15px] outline-none"
            >
              Block
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ReportSheet
        open={report}
        onOpenChange={setReport}
        targetType="USER"
        targetId={userId}
        name={name}
        onDone={onRemoved}
      />
    </>
  );
}
