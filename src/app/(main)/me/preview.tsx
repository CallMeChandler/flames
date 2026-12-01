"use client";
import { ProfileView } from "@/components/dating/profile-view";
import type { ProfileCard } from "@/components/dating/types";

export function PreviewToggle({ card }: { card: ProfileCard }) {
  return (
    <section aria-label="Profile preview" className="pb-6">
      <h2 className="text-ink-3 mb-3 text-xs font-semibold tracking-[0.14em] uppercase">Preview</h2>
      <ProfileView p={card} />
    </section>
  );
}
