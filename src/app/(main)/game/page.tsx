import { FlamesGame } from "@/components/motion/flames-game";
import { PageHeader } from "@/components/ui/states";

export default function GamePage() {
  return (
    <div>
      <PageHeader
        title="Play FLAMES"
        subtitle="The game from the last page of everyone's notebook. Names stay on your phone, and the result means nothing at all."
      />
      <div className="px-5">
        <FlamesGame />
        <h2 className="mt-8 font-semibold">How it works</h2>
        <p className="text-ink-2 mt-1">
          Cross out the letters both names share and count what&apos;s left. Count around F, L, A,
          M, E, S that many times, crossing one off each round. The last letter standing is your
          answer: friends, love, affection, marriage, enemies or siblings.
        </p>
      </div>
    </div>
  );
}
