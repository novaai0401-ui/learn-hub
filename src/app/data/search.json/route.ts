import { buildSearchIndex } from "@/lib/studyData";

// Prerendered to a static file in every build, including the Android export.
export const dynamic = "force-static";

export async function GET() {
  return Response.json(await buildSearchIndex());
}
