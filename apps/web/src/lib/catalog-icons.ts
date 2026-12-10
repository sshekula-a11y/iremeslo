/** Ikony hlavních oborů katalogu: v databázi je název ikony (car, hammer…), na webu se ukáže emoji.
 *  Neznámý název se nezobrazí vůbec – nikdy ne jako anglické slovo. Emoji uložené přímo v databázi projde beze změny. */
const ICONS: Record<string, string> = {
  car: "🚗", building: "🏗️", hammer: "🔨", sparkles: "🧽", zap: "⚡", factory: "🏭", truck: "🚚",
  armchair: "🪑", trees: "🌳", home: "🏠", laptop: "💻", megaphone: "📣", package: "📦", shield: "🛡️",
  "heart-pulse": "🩺", utensils: "🍽️", plane: "✈️", scale: "⚖️", shirt: "👕", user: "🧑",
};

export function catalogIcon(icon: string | null | undefined): string | null {
  const v = icon?.trim();
  if (!v) return null;
  if (ICONS[v]) return ICONS[v];
  return /^[\x00-\x7F]+$/.test(v) ? null : v; // čisté ASCII = název ikony, kterou neznáme → nic
}
