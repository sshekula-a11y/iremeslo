export type ContactState = { ok?: boolean; error?: string; values?: Record<string, string> };

const TOPICS = new Set(["remeslnik", "zakaznik", "predplatne", "jine"]);

export type ContactCheck =
  | { robot: true }
  | { robot?: false; error: string; values: Record<string, string> }
  | { robot?: false; error?: undefined; values: { name: string; email: string; topic: string; message: string } };

/**
 * Kontrola kontaktního formuláře (běží v prohlížeči – zprávu odesílá prohlížeč, aby databáze viděla skutečnou IP
 * odesílatele kvůli limitu zpráv). Proti robotům: skryté pole „web“ musí zůstat prázdné a formulář nesmí být
 * odeslaný dřív než 3 s po zobrazení.
 */
export function checkContact(form: FormData): ContactCheck {
  const values = {
    name: String(form.get("name") ?? "").trim().slice(0, 100),
    email: String(form.get("email") ?? "").trim().slice(0, 254),
    topic: String(form.get("topic") ?? "jine"),
    message: String(form.get("message") ?? "").trim().slice(0, 4000),
  };
  const started = Number(form.get("t") ?? 0);
  if (String(form.get("web") ?? "") !== "" || !started || Date.now() - started < 3000) return { robot: true };
  if (values.name.length < 2) return { error: "Vyplňte prosím jméno.", values };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) return { error: "Zkontrolujte e-mail – na něj vám odpovíme.", values };
  if (!TOPICS.has(values.topic)) values.topic = "jine";
  if (values.message.length < 10) return { error: "Napište prosím, s čím vám můžeme pomoct (aspoň pár slov).", values };
  if (form.get("consent") !== "on") return { error: "Potvrďte prosím souhlas se zpracováním údajů kvůli odpovědi.", values };
  return { values };
}
