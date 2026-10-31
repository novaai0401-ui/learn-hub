import { getTracks } from "@/lib/content";
import { buildCardFile, buildCardManifest } from "@/lib/studyData";

// One static JSON file per track plus index.json; this folder sits outside src/app/api so the export keeps it.
export const dynamic = "force-static";
export const dynamicParams = false;

export async function generateStaticParams() {
  return [{ file: "index.json" }, ...(await getTracks()).map((t) => ({ file: `${t.id}.json` }))];
}

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const id = file.replace(/\.json$/, "");
  if (id === "index") return Response.json(await buildCardManifest());
  const data = await buildCardFile(id);
  return data ? Response.json(data) : new Response("Not found", { status: 404 });
}
