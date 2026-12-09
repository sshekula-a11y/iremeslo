"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hideDirectoryFirm } from "@/lib/directory";

/** Námitka (GDPR): stránku firmy z adresáře skryje kdokoli; vrátit ji může jen správce. */
export async function hideFirm(formData: FormData) {
  const ico = String(formData.get("ico") ?? "");
  if (!/^\d{8}$/.test(ico) || formData.get("souhlas") !== "1") redirect(`/firma/${ico}`);
  await hideDirectoryFirm(ico);
  revalidatePath(`/firma/${ico}`);
  redirect("/adresar?skryto=1");
}
