"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Je návštěvník přihlášený? Jen pro vzhled veřejného webu (tlačítko „Do aplikace“ místo „Přihlášení“).
 * Čte relaci z cookie v prohlížeči bez dotazu na server, takže stránky zůstávají statické.
 * Na serveru a před načtením vrací false – o přístupu k datům rozhoduje vždy server.
 */
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}
