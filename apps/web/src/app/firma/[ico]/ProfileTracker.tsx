"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

type Kind = "view" | "web" | "phone" | "email";

function track(ico: string, kind: Kind) {
  // jednou za návštěvu (záložku prohlížeče) a druh – opakované kliknutí statistiky nenafukuje
  const key = `profil:${ico}:${kind}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {}
  // dotaz Supabase se odešle až při .then() – bez něj by se nic nezapsalo
  createClient().rpc("profile_event", { p_ico: ico, p_kind: kind }).then(() => {}, () => {});
}

/** Započte zobrazení profilu (statistiky pro firmu). Náhled majitele v aplikaci se nepočítá. */
export function ProfileView({ ico }: { ico: string }) {
  useEffect(() => { track(ico, "view"); }, [ico]);
  return null;
}

/** Odkaz na web, telefon nebo e-mail firmy, který se započte do statistik. */
export function TrackedLink({ ico, kind, href, className, children, external }: {
  ico: string; kind: Exclude<Kind, "view">; href: string; className?: string; children: React.ReactNode; external?: boolean;
}) {
  return (
    <a href={href} className={className} onClick={() => track(ico, kind)} data-testid={`profil-${kind}`}
      {...(external ? { target: "_blank", rel: "nofollow noopener" } : {})}>
      {children}
    </a>
  );
}
