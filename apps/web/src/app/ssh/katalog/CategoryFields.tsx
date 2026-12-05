import { INQUIRY_CATEGORIES } from "@/lib/inquiries";

export type CategoryRow = {
  id: string; parent_id: string | null; name: string; slug: string; path: string; level: number; description: string | null; icon: string | null;
  image_url: string | null; sort_order: number; is_active: boolean; is_featured: boolean; seo_title: string | null; seo_description: string | null;
  legacy_category: string | null;
};

/** Pole kategorie (vytvoření i úprava). Rodiče nabízí bez sebe a svých podkategorií – cyklus hlídá i databáze. */
export function CategoryFields({ c, parents, parentId, requireParent = false }: {
  c?: CategoryRow; parents: { id: string; path: string; name: string; level: number }[]; parentId?: string | null; requireParent?: boolean;
}) {
  const options = c ? parents.filter((p) => p.id !== c.id && !p.path.startsWith(c.path + "/")) : parents;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="flags" value="1" />
      <div><label className="label" htmlFor="name">Název</label><input className="field" id="name" name="name" required minLength={2} maxLength={150} defaultValue={c?.name ?? ""} /></div>
      <div>
        <label className="label" htmlFor="slug">Slug (adresa)</label>
        <input className="field" id="slug" name="slug" maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={c?.slug ?? ""} placeholder="vytvoří se z názvu" />
        <p className="mt-1 text-[12px] text-muted">Po změně se stará adresa přesměruje (301).</p>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="parent_id">Nadřazená položka</label>
        <select className="field" id="parent_id" name="parent_id" defaultValue={c ? c.parent_id ?? "" : parentId ?? ""} required={requireParent}>
          <option value="">{requireParent ? "— vyberte, pod co položka patří —" : "— hlavní obor (nejvyšší úroveň) —"}</option>
          {options.map((p) => <option key={p.id} value={p.id}>{"  ".repeat(p.level - 1)}{p.name} ({p.path})</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="description">Popis (zobrazí se na stránce /obory/…; od 150 znaků se stránka indexuje)</label>
        <textarea className="field" id="description" name="description" rows={4} maxLength={5000} defaultValue={c?.description ?? ""} />
      </div>
      <div><label className="label" htmlFor="seo_title">SEO titulek</label><input className="field" id="seo_title" name="seo_title" maxLength={255} defaultValue={c?.seo_title ?? ""} placeholder="výchozí: název + iŘemeslo" /></div>
      <div><label className="label" htmlFor="seo_description">SEO popis</label><input className="field" id="seo_description" name="seo_description" maxLength={500} defaultValue={c?.seo_description ?? ""} /></div>
      <div><label className="label" htmlFor="sort_order">Pořadí</label><input className="field num" id="sort_order" name="sort_order" type="number" defaultValue={c?.sort_order ?? 0} /></div>
      <div><label className="label" htmlFor="icon">Ikona (emoji nebo název)</label><input className="field" id="icon" name="icon" maxLength={100} defaultValue={c?.icon ?? ""} /></div>
      <div><label className="label" htmlFor="image_url">Obrázek (https://…)</label><input className="field" id="image_url" name="image_url" maxLength={1000} defaultValue={c?.image_url ?? ""} /></div>
      <div>
        <label className="label" htmlFor="legacy_category">Obor ve starém seznamu poptávek</label>
        <select className="field" id="legacy_category" name="legacy_category" defaultValue={c?.legacy_category ?? ""}>
          <option value="">— zdědit od nadřazené —</option>
          {INQUIRY_CATEGORIES.filter(([v]) => v !== "prumysl").map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-5 sm:col-span-2">
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} className="size-4 accent-accent" /> Aktivní (vidí zákazníci i firmy)</label>
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" name="is_featured" defaultChecked={c?.is_featured ?? false} className="size-4 accent-accent" /> Doporučené</label>
      </div>
    </div>
  );
}
