import "server-only";
import { headers } from "next/headers";

/** Adresa, na které aplikace právě běží (https://www.iremeslo.cz, při testu localhost) – pro načtení písem a loga do PDF. */
export async function currentOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "www.iremeslo.cz";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
