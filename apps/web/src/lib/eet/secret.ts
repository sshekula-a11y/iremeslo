import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Šifrování soukromého klíče pokladního certifikátu (AES-256-GCM). Klíč je jen v proměnné prostředí
 * EET_CERT_KEY na Vercelu (32 bajtů v base64, např. `openssl rand -base64 32`) – v databázi je jen
 * zašifrovaný text. Bez proměnné je EET v aplikaci vypnuté.
 */
function masterKey(): Buffer | null {
  const raw = process.env.EET_CERT_KEY?.trim();
  if (!raw) return null;
  const k = Buffer.from(raw, "base64");
  return k.length === 32 ? k : null;
}

export const eetConfigured = () => masterKey() !== null;

export function sealSecret(plain: string, context: string): string {
  const k = masterKey();
  if (!k) throw new Error("EET_CERT_KEY chybí nebo nemá 32 bajtů.");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  c.setAAD(Buffer.from(context, "utf8")); // šifra patří jen k této firmě – jinam přenesená se nerozšifruje
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function openSecret(sealed: string, context: string): string {
  const k = masterKey();
  if (!k) throw new Error("EET_CERT_KEY chybí nebo nemá 32 bajtů.");
  const [v, iv, tag, ct] = sealed.split(":");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Neznámý formát uloženého klíče.");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAAD(Buffer.from(context, "utf8"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
}
