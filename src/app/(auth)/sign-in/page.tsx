import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authorization/actor";
import { SignInForm } from "./sign-in-form";
import { Logo } from "@/components/brand/mark";
import { Sticker } from "@/components/paper/sticker";
import { Tape } from "@/components/paper/tape";
import Link from "next/link";

export const metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getSessionUser()) redirect("/app");
  const demo = process.env.DEMO_MODE === "true" && process.env.NODE_ENV !== "production";
  return (
    <main id="main" className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col px-6">
      <div className="py-6">
        <Link href="/" aria-label="FLAMES home">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-1 flex-col justify-center pb-16">
        <div className="bg-surface ruled shadow-lift relative rounded-[8px] px-6 pt-10 pb-8">
          <Tape className="-top-3 left-8 -rotate-6" />
          <span className="absolute -top-10 right-3">
            <Sticker slug="same" size={66} />
          </span>
          <SignInForm demo={demo} />
        </div>
      </div>
    </main>
  );
}
