import { llmsFull } from "@/lib/llms";

export const revalidate = 1800;

export async function GET() {
  return new Response(await llmsFull(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=1800" } });
}
