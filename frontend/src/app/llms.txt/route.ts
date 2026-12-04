import { llmsIndex } from "@/lib/llms";

export const revalidate = 1800;

export async function GET() {
  return new Response(await llmsIndex(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=1800" } });
}
