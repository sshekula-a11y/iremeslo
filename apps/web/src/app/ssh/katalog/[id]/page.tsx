import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDate, requireAdmin } from "@/lib/admin";
import { FIELD_TYPES } from "@/lib/catalog/admin";
import { TYPE_LABEL, catalogHref, type CatalogType, type FormField } from "@/lib/catalog";
import { ActionForm } from "../../ActionForm";
import { deleteCategory, deleteField, saveField, saveTerms, updateCategory } from "../actions";
import { CategoryFields, type CategoryRow } from "../CategoryFields";
import { AuditList, type AuditEntry } from "../AuditList";

export const metadata: Metadata = { title: { absolute: "Úprava katalogu · Administrace iRemeslo" } };

type OwnField = FormField & { id: string; sort_order: number; is_active: boolean };

export default async function EditCategory({ params, searchParams }: PageProps<"/ssh/katalog/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [{ data: c }, { data: all }, { data: syn }, { data: kw }, { data: own }, { data: stats }, { data: audit }, { data: redirects }] = await Promise.all([
    supabase.from("categories").select("id, parent_id, name, slug, path, level, type, description, icon, image_url, sort_order, is_active, is_featured, seo_title, seo_description, legacy_category").eq("id", id).maybeSingle(),
    supabase.from("categories").select("id, parent_id, path, name, level").order("path").limit(10000),
    supabase.from("category_synonyms").select("synonym").eq("category_id", id).order("synonym"),
    supabase.from("category_keywords").select("keyword").eq("category_id", id).order("keyword"),
    supabase.from("category_form_fields").select("id, key, label, type, placeholder, help, required, sort_order, options, validation, show_if, repeatable, is_active").eq("category_id", id).order("sort_order").order("key"),
    supabase.rpc("admin_catalog_stats"),
    supabase.rpc("admin_catalog_audit", { p_limit: 30, p_row: id }),
    supabase.from("category_redirects").select("old_path").eq("category_id", id),
  ]);
  if (!c) notFound();
  const cat = c as CategoryRow & { type: CatalogType };
  const list = (all ?? []) as { id: string; parent_id: string | null; path: string; name: string; level: number }[];
  const children = list.filter((x) => x.parent_id === id);
  const crumbs = cat.path.split("/").map((_, i, a) => list.find((x) => x.path === a.slice(0, i + 1).join("/"))).filter(Boolean) as typeof list;
  const s = ((stats ?? {}) as Record<string, { providers: number; inquiries: number }>)[id] ?? { providers: 0, inquiries: 0 };
  const fields = (own ?? []) as OwnField[];
  // Zděděná pole (z nadřazených kategorií) – jen informace, upravují se u rodiče
  const ancestorIds = crumbs.slice(0, -1).map((x) => x.id);
  const { data: inherited } = ancestorIds.length
    ? await supabase.from("category_form_fields").select("key, label, type, category_id").in("category_id", ancestorIds).eq("is_active", true)
    : { data: [] };

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-1 text-[14px] text-muted" aria-label="Umístění">
        <Link href="/ssh/katalog" className="hover:text-ink">Katalog</Link>
        {crumbs.map((x) => <span key={x.id}> › {x.id === id ? <strong className="text-ink">{x.name}</strong> : <Link href={`/ssh/katalog/${x.id}`} className="hover:text-ink">{x.name}</Link>}</span>)}
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-extrabold">{cat.name}</h1>
          <p className="text-[14px] text-muted">
            {TYPE_LABEL[cat.type]} · /obory/{cat.path} · {s.providers} firem se specializací · {s.inquiries} poptávek
            {!cat.is_active && <strong className="text-warn"> · neaktivní</strong>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {cat.is_active && <Link href={catalogHref(cat.path)} target="_blank" className="btn-ghost min-h-10">Zobrazit na webu</Link>}
          {cat.level < 8 && <Link href={`/ssh/katalog/nova?rodic=${id}`} className="btn-ghost min-h-10">Přidat podkategorii</Link>}
        </div>
      </div>
      {sp.nova === "1" && <p className="rounded-xl bg-ok-soft px-4 py-2 text-[14px] text-ok" role="status">Vytvořeno. Doplňte synonyma a případně pole formuláře.</p>}

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="zaklad">
        <h2 id="zaklad" className="font-display text-[19px] font-bold">Základní údaje a SEO</h2>
        <ActionForm action={updateCategory} submit="Uložit změny">
          <input type="hidden" name="id" value={id} />
          <CategoryFields c={cat} parents={list} />
        </ActionForm>
        {(redirects ?? []).length > 0 && (
          <p className="text-[13px] text-muted">Přesměrované staré adresy: {(redirects as { old_path: string }[]).map((r) => `/obory/${r.old_path}`).join(", ")}</p>
        )}
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="vyrazy">
        <h2 id="vyrazy" className="font-display text-[19px] font-bold">Synonyma a klíčová slova</h2>
        <p className="text-[14px] text-muted">Podle nich zákazník službu najde v našeptávači i s překlepem nebo bez diakritiky a podle nich se rozpoznává obor z popisu poptávky. Jeden výraz na řádek.</p>
        <ActionForm action={saveTerms} submit="Uložit výrazy">
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="synonyms">Synonyma (jak to lidé říkají)</label>
              <textarea className="field" id="synonyms" name="synonyms" rows={8} defaultValue={((syn ?? []) as { synonym: string }[]).map((x) => x.synonym).join("\n")} /></div>
            <div><label className="label" htmlFor="keywords">Klíčová slova (slova v popisu poptávky)</label>
              <textarea className="field" id="keywords" name="keywords" rows={8} defaultValue={((kw ?? []) as { keyword: string }[]).map((x) => x.keyword).join("\n")} /></div>
          </div>
        </ActionForm>
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="formular">
        <h2 id="formular" className="font-display text-[19px] font-bold">Pole poptávkového formuláře</h2>
        <p className="text-[14px] text-muted">Pole se dědí do všech podkategorií a služeb; pole se stejným klíčem v podkategorii má přednost.</p>
        {(inherited ?? []).length > 0 && (
          <p className="text-[13px] text-muted">Zděděno: {(inherited as { key: string; label: string; category_id: string }[]).map((f) => `${f.label} (${list.find((x) => x.id === f.category_id)?.name})`).join(", ")}</p>
        )}
        <ul className="space-y-2">
          {fields.map((f) => (
            <li key={f.id}>
              <details className="rounded-xl border border-line">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 px-3 py-2 text-[14px]">
                  <strong>{f.label}</strong><span className="text-muted">{f.key} · {FIELD_TYPES.find(([t]) => t === f.type)?.[1]}{f.required ? " · povinné" : ""}{f.show_if ? " · podmíněné" : ""}{f.repeatable ? " · opakovatelné" : ""}{!f.is_active ? " · vypnuté" : ""}</span>
                </summary>
                <div className="space-y-3 border-t border-line p-3">
                  <ActionForm action={saveField} submit="Uložit pole"><FieldInputs categoryId={id} f={f} /></ActionForm>
                  <ActionForm action={deleteField} submit="Smazat pole" tone="danger"><input type="hidden" name="field_id" value={f.id} /></ActionForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details className="rounded-xl border border-dashed border-line">
          <summary className="cursor-pointer px-3 py-2 text-[14px] font-semibold text-accent-ink">+ Přidat pole</summary>
          <div className="border-t border-line p-3"><ActionForm action={saveField} submit="Přidat pole" tone="primary"><FieldInputs categoryId={id} /></ActionForm></div>
        </details>
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="smazat">
        <h2 id="smazat" className="font-display text-[19px] font-bold">Smazání</h2>
        <p className="text-[14px] text-muted">
          Smazat jde jen položku bez podkategorií ({children.length}), bez firem se specializací ({s.providers}) a bez poptávek ({s.inquiries}).
          Jinak ji deaktivujte (zaškrtávátko „Aktivní“ výše) – zmizí z webu i z výběru, data zůstanou.
        </p>
        <ActionForm action={deleteCategory} submit="Smazat natrvalo" tone="danger"><input type="hidden" name="id" value={id} /></ActionForm>
      </section>

      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="historie">
        <h2 id="historie" className="font-display text-[19px] font-bold">Historie změn</h2>
        <AuditList entries={(audit ?? []) as AuditEntry[]} />
        <p className="text-[12px] text-muted">Poslední úprava: {adminDate((audit as AuditEntry[] | null)?.[0]?.at, true)}</p>
      </section>
    </div>
  );
}

function FieldInputs({ categoryId, f }: { categoryId: string; f?: OwnField }) {
  const p = f ? `${f.id}-` : "new-";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="category_id" value={categoryId} />
      {f && <input type="hidden" name="field_id" value={f.id} />}
      <div><label className="label" htmlFor={`${p}label`}>Popisek</label><input className="field" id={`${p}label`} name="label" required defaultValue={f?.label ?? ""} /></div>
      <div><label className="label" htmlFor={`${p}key`}>Klíč (a-z, 0-9, _)</label><input className="field" id={`${p}key`} name="key" required pattern="[a-z][a-z0-9_]{0,39}" defaultValue={f?.key ?? ""} /></div>
      <div><label className="label" htmlFor={`${p}type`}>Typ</label>
        <select className="field" id={`${p}type`} name="type" defaultValue={f?.type ?? "text"}>{FIELD_TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor={`${p}sort`}>Pořadí</label><input className="field num" id={`${p}sort`} name="sort_order" type="number" defaultValue={f?.sort_order ?? 0} /></div>
      <div><label className="label" htmlFor={`${p}ph`}>Nápověda v poli</label><input className="field" id={`${p}ph`} name="placeholder" defaultValue={f?.placeholder ?? ""} /></div>
      <div><label className="label" htmlFor={`${p}help`}>Vysvětlivka pod polem</label><input className="field" id={`${p}help`} name="help" defaultValue={f?.help ?? ""} /></div>
      <div><label className="label" htmlFor={`${p}opt`}>Možnosti výběru (jedna na řádek)</label><textarea className="field" id={`${p}opt`} name="options" rows={3} defaultValue={f?.options.join("\n") ?? ""} /></div>
      <div className="grid grid-cols-3 gap-2">
        <div><label className="label" htmlFor={`${p}min`}>Min.</label><input className="field num" id={`${p}min`} name="min" defaultValue={f?.validation.min ?? ""} /></div>
        <div><label className="label" htmlFor={`${p}max`}>Max.</label><input className="field num" id={`${p}max`} name="max" defaultValue={f?.validation.max ?? ""} /></div>
        <div><label className="label" htmlFor={`${p}ml`}>Max. znaků</label><input className="field num" id={`${p}ml`} name="maxLength" defaultValue={f?.validation.maxLength ?? ""} /></div>
      </div>
      <div><label className="label" htmlFor={`${p}sk`}>Zobrazit jen když pole (klíč)…</label><input className="field" id={`${p}sk`} name="show_key" defaultValue={f?.show_if?.key ?? ""} /></div>
      <div><label className="label" htmlFor={`${p}se`}>…má hodnotu (jedna na řádek)</label><textarea className="field" id={`${p}se`} name="show_equals" rows={2} defaultValue={f?.show_if?.equals.join("\n") ?? ""} /></div>
      <div className="flex flex-wrap gap-5 sm:col-span-2 text-[14px]">
        <label className="flex items-center gap-2"><input type="checkbox" name="required" defaultChecked={f?.required ?? false} className="size-4 accent-accent" /> Povinné</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="repeatable" defaultChecked={f?.repeatable ?? false} className="size-4 accent-accent" /> Opakovatelné (víc hodnot)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={f?.is_active ?? true} className="size-4 accent-accent" /> Zapnuté</label>
      </div>
    </div>
  );
}
