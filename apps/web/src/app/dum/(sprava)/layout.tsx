import type { Metadata } from "next";
import { requireSvj } from "@/lib/svj";
import { DumShell } from "../DumShell";

export const metadata: Metadata = { title: { template: "%s · iRemeslo SVJ", default: "iRemeslo SVJ" }, robots: { index: false } };

export default async function DumLayout({ children }: { children: React.ReactNode }) {
  const svj = await requireSvj();
  return <DumShell svj={svj.name} all={svj.all}>{children}</DumShell>;
}
