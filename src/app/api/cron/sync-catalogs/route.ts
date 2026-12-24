import { timingSafeEqual } from "node:crypto";
import { syncAll, tick } from "@/lib/sync";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || auth.length !== expected.length || !timingSafeEqual(auth, expected))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(
    new URL(req.url).searchParams.has("scheduled") ? await tick() : { results: await syncAll() },
  );
}
