import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/claude";
import { ChatClient } from "./ChatClient";

export const metadata: Metadata = { title: "Zeptejte se účetní" };

export default async function AskAccountantPage() {
  const company = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.rpc("ai_quota", { p_company: company.id });
  const q = (data ?? {}) as { chat_used?: number; chat_limit?: number };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <p className="text-[13px]"><Link href="/app/ucetni" className="font-semibold text-accent-ink underline">← Daně a odvody</Link></p>
        <h1 className="mt-1 font-display text-[24px] font-extrabold">Zeptejte se účetní</h1>
        <p className="text-[14px] text-muted">
          AI účetní odpoví na otázky k daním, pojištění, DPH, fakturám a výdajům. Vidí čísla vaší firmy z aplikace
          (příjmy, výdaje, režim danění, termíny), ne údaje vašich zákazníků.
        </p>
      </div>
      <ChatClient enabled={aiConfigured()} used={q.chat_used ?? 0} limit={q.chat_limit ?? 0} />
      <p className="text-[12px] text-muted">
        Odpovědi jsou obecné informace, ne závazné daňové poradenství. Před důležitým rozhodnutím (změna režimu, registrace k DPH)
        si je ověřte u účetní nebo na finančním úřadě. Rozhovor se neukládá – po zavření okna zmizí.
      </p>
    </div>
  );
}
