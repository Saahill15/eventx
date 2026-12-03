import type { Metadata } from "next";
import { AuthForm } from "@/components/AuthForm";
import { authArt } from "@/lib/authArt";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; expired?: string }> }) {
  const { next, expired } = await searchParams;
  const art = await authArt();
  return <AuthForm mode="login" next={next} expired={expired === "1"} art={art.tiles} liveFests={art.liveFests} />;
}
