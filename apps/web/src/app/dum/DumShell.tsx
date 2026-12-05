"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { signOut } from "@/app/prihlaseni/actions";
import { switchSvj } from "./actions";

const NAV: { href: string; label: string; icon: IconName; exact?: boolean }[] = [
  { href: "/dum", label: "Přehled", icon: "home", exact: true },
  { href: "/dum/zavady", label: "Závady", icon: "send" },
  { href: "/dum/opravy", label: "Opravy", icon: "briefcase" },
  { href: "/dum/revize", label: "Revize", icon: "calendar" },
  { href: "/dum/naklady", label: "Náklady a příjmy", icon: "cash" },
  { href: "/dum/rozpocet", label: "Rozpočet", icon: "chart" },
  { href: "/dum/jednotky", label: "Jednotky a vlastníci", icon: "users" },
  { href: "/dum/nastaveni", label: "Dům a nastavení", icon: "cog" },
];

/** Kostra iRemeslo SVJ: boční panel na počítači, horní lišta s výsuvným menu na telefonu. */
export function DumShell({ svj, all, children }: { svj: string; all: { id: string; name: string }[]; children: React.ReactNode }) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) { setLastPath(path); setDrawer(false); }

  const side = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-1 pt-4">
        <Link href="/dum" aria-label="Přehled"><Logo height={28} /></Link>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-accent-ink">SVJ · betaverze zdarma</p>
      </div>
      {all.length > 1 && (
        <form action={switchSvj} className="px-3 pb-2">
          <label htmlFor="svj-switch" className="sr-only">Společenství</label>
          <select id="svj-switch" name="svj" defaultValue={all.find((a) => a.name === svj)?.id} className="field h-10 text-[14px]"
            onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {all.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </form>
      )}
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3" aria-label="Menu SVJ">
        <ul className="space-y-0.5">
          {NAV.map((it) => {
            const on = it.exact ? path === it.href : path === it.href || path.startsWith(it.href + "/");
            return (
              <li key={it.href}>
                <Link href={it.href} aria-current={on ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[15px] font-semibold ${on ? "bg-accent-soft text-ink" : "text-ink/80 hover:bg-paper hover:text-ink"}`}>
                  <Icon name={it.icon} className="size-5 shrink-0 text-muted" />{it.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href="/dum/novy" className="mt-3 flex min-h-10 items-center gap-2 rounded-lg px-3 text-[13px] text-muted hover:bg-paper hover:text-ink">
          <Icon name="plus" className="size-4" /> Další společenství
        </Link>
      </nav>
      <div className="border-t border-line px-3 py-3">
        <p className="truncate px-3 text-[13px] font-semibold" title={svj}>{svj}</p>
        <form action={signOut}>
          <button className="mt-1 flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-[14px] text-muted hover:bg-paper hover:text-ink">
            <Icon name="logout" className="size-5" /> Odhlásit
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64 print:pl-0">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-white lg:flex print:!hidden" aria-label="Menu SVJ">{side}</aside>
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-white px-3 py-2 lg:hidden print:hidden">
        <button type="button" className="flex size-11 items-center justify-center rounded-xl text-ink hover:bg-paper" aria-label="Otevřít menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
          <Icon name="menu" className="size-6" />
        </button>
        <Link href="/dum" aria-label="Přehled" className="mr-auto"><Logo height={26} priority /></Link>
        <Link href="/dum/zavady#nova" className="btn-primary flex h-10 items-center gap-1.5 px-3 text-[14px]"><Icon name="plus" /> Závada</Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-5 lg:px-8">{children}</main>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu SVJ">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Zavřít menu" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col bg-white shadow-2xl">
            <button type="button" className="absolute right-2 top-2 z-10 flex size-10 items-center justify-center rounded-xl hover:bg-paper" aria-label="Zavřít menu" onClick={() => setDrawer(false)}>
              <Icon name="close" />
            </button>
            {side}
          </div>
        </div>
      )}
    </div>
  );
}
