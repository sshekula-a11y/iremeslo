"use client";

import { useEffect, useState } from "react";

/** Adresa, na kterou šel potvrzovací odkaz (z relace prohlížeče – v adrese stránky být nesmí kvůli měření). */
export function SentEmail() {
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setEmail(sessionStorage.getItem("iremeslo-poptavka-email")); } catch { /* soukromé okno */ }
  }, []);
  return email ? <strong className="block break-all text-[17px] text-ink">{email}</strong> : null;
}
