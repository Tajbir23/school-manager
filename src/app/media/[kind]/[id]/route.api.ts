import { getDb } from "@/server/db";
import { decodeImage, loadImage, publicAccountId } from "@/server/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public images of the website: /media/school/logo, /media/school/head, /media/staff/<id>, /media/post/<id>[?s=thumb]. */
export async function GET(req: Request, ctx: { params: Promise<{ kind: string; id: string }> }): Promise<Response> {
  const { kind, id } = await ctx.params;
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  if (!["school", "staff", "post"].includes(kind) || !/^[\w.-]{1,120}$/.test(id)) return notFound();
  const url = new URL(req.url);
  try {
    const db = await getDb();
    const accountId = await publicAccountId(db);
    const variant = url.searchParams.get("s") === "thumb" ? "thumb" : "full";
    const image = accountId ? decodeImage(await loadImage(db, accountId, kind, id, variant)) : null;
    if (!image) return notFound();
    // URLs carry ?v=<updatedAt>, so a versioned image never changes.
    const versioned = url.searchParams.has("v");
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        "Content-Type": image.type,
        "Content-Length": String(image.bytes.length),
        "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return notFound();
  }
}
