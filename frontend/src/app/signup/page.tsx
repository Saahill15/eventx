import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { authArt } from "@/lib/authArt";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const art = await authArt();
  return <AuthForm mode="signup" next={next} art={art.tiles} liveFests={art.liveFests} />;
}
