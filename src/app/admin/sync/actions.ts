"use server";
import { revalidatePath } from "next/cache";
import { and, eq, gte } from "drizzle-orm";
import { db, offers, sources } from "@/lib/db";
import { type Store, stores, today } from "@/lib/catalog";
import { syncAll } from "@/lib/sync";
import { allowed } from "@/lib/sync/http";
export async function sync() {
  await syncAll();
  revalidatePath("/", "layout");
}
export async function updateSource(store: Store, url: string) {
  if (!stores.includes(store) || url.length > 2048 || !allowed(store, url)) return false;
  db().update(sources).set({ url }).where(eq(sources.store, store)).run();
  revalidatePath("/admin/sync");
  return true;
}
export async function reviewItem(id: string, approve: boolean) {
  db()
    .update(offers)
    .set({ status: approve ? "published" : "rejected" })
    .where(and(eq(offers.id, id), eq(offers.status, "review"), gte(offers.end, today())))
    .run();
  revalidatePath("/", "layout");
}
