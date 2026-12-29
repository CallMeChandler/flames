"use client";
import { ProfileView } from "@/components/dating/profile-view";
import type { ProfileCard } from "@/components/dating/types";

export function PreviewToggle({ card }: { card: ProfileCard }) {
  return (
    <section aria-label="Profile preview" className="pb-6">
      <h2 className="mb-3 text-lg font-semibold">What other people see</h2>
      <ProfileView p={card} />
    </section>
  );
}
