import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/authorization/actor";
import { SignInForm } from "./sign-in-form";
import { Logo } from "@/components/brand/mark";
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
        <SignInForm demo={demo} />
      </div>
    </main>
  );
}
