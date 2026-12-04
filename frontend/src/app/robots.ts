import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/api";

// Accounts, workspaces and one-off pages stay out of every index
const PRIVATE = ["/admin", "/dashboard", "/my-passes", "/profile", "/notifications", "/gate", "/payments", "/visiting-pass", "/certificates", "/login", "/signup", "/forgot-password", "/reset-password", "/fests/*/contingent"];
// Search and answer engines that cite their sources: welcome on the public pages, so HiveOut shows up in their answers
const ANSWER_ENGINES = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "DuckAssistBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: ANSWER_ENGINES, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
