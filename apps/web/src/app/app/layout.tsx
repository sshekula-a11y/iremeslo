import { after } from "next/server";
import { requireCompany } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { todayInPrague } from "@/lib/calendar";
import { SubscriptionBar, type SubscriptionInfo } from "@/components/SubscriptionBar";
import { KeyboardWatcher } from "@/components/KeyboardWatcher";
import { EmailBar, type EmailStatus } from "@/components/EmailBar";
import { AppShell } from "./AppShell";
import { ChoosePlanModal } from "@/components/ChoosePlanModal";
import { loadUnread, unreadTotal } from "@/lib/job-messages";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const company = await requireCompany();
  const isWorker = company.role === "worker";
  const supabase = await createClient();
  const [{ data: sub }, { data: emailStatus }, unread] = await Promise.all([
    isWorker ? Promise.resolve({ data: null }) : supabase.rpc("my_subscription", { p_company: company.id }),
    supabase.rpc("my_email_status"),
    loadUnread(company.id).catch(() => new Map()),
  ]);
  // Aktivní uživatelé pro přehled v administraci: jeden záznam za den, až po odeslání stránky.
  after(async () => { await supabase.rpc("touch_activity"); });
  // Po skončení zkušební doby / předplatného: majiteli hned nabídnout výběr balíčku (když ještě nic neobjednal ani nezaplatil).
  const s = sub as SubscriptionInfo | null;
  const offerPlan = company.role === "owner" && !!s && !s.ok && !s.order_pending && !s.pending_plan_name;

  return (
    <>
      <KeyboardWatcher />
      <AppShell
        worker={isWorker}
        companyName={company.name}
        unread={unreadTotal(unread)}
        banners={<>
          <EmailBar status={(emailStatus as EmailStatus | null) ?? null} />
          {!isWorker && <SubscriptionBar sub={(sub as SubscriptionInfo | null) ?? null} today={todayInPrague()} />}
        </>}
      >
        {children}
      </AppShell>
      {offerPlan && <ChoosePlanModal ended={s!.status === "trialing" ? "trial" : "paid"} />}
    </>
  );
}
