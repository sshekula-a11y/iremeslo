"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useFormAction } from "@/lib/use-form-action";
import { DefectPhotoPicker } from "../../DefectPhotos";
import { createDefect, type SvjState } from "../../actions";

/** Nová závada zapsaná výborem (např. nahlášená telefonem). */
export function NewDefect({ buildings, units }: { buildings: { id: string; name: string }[]; units: { id: string; label: string; building_id: string }[] }) {
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(buildings[0]?.id ?? "");
  const onBusy = useCallback((b: boolean) => setBusy(b), []);
  const myUnits = units.filter((u) => u.building_id === building);
  const [state, form, pending] = useFormAction(createDefect, {} as SvjState);
  return (
    <form {...form} className="space-y-3" data-testid="nova-zavada">
      <input type="hidden" name="photos_folder" value={folder} />
      <label className="block"><span className="label">Co se stalo?</span>
        <input name="title" required minLength={3} maxLength={120} className="field" placeholder="např. Kape voda ve sklepě" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {buildings.length > 1 && (
          <label className="block"><span className="label">Dům</span>
            <select name="building" className="field" value={building} onChange={(e) => setBuilding(e.target.value)}>
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
        )}
        {buildings.length === 1 && <input type="hidden" name="building" value={building} />}
        {myUnits.length > 0 ? (
          <label className="block"><span className="label">Byt / jednotka (nepovinné)</span>
            <select name="unit" className="field" defaultValue="">
              <option value="">Společné prostory (žádný byt)</option>
              {myUnits.map((u) => <option key={u.id} value={u.id}>Jednotka {u.label}</option>)}
            </select></label>
        ) : (
          <div data-testid="zavada-bez-jednotek"><span className="label">Byt / jednotka</span>
            <p className="text-[14px] text-muted">V domě zatím nejsou zapsané žádné byty. Závada se zapíše ke společným prostorám.{" "}
              <Link href="/dum/jednotky" className="font-semibold text-accent-ink underline">Zapsat jednotky</Link></p>
            <input type="hidden" name="unit" value="" /></div>
        )}
        <label className="block"><span className="label">Kde přesně</span>
          <input name="location" maxLength={120} className="field" placeholder="schodiště, 3. patro" /></label>
        <label className="block"><span className="label">Naléhavost</span>
          <select name="priority" className="field" defaultValue="bezna">
            <option value="bezna">Běžná</option><option value="vysoka">Spěchá</option><option value="havarie">Havárie</option>
          </select></label>
      </div>
      <label className="block"><span className="label">Popis</span>
        <textarea name="description" maxLength={4000} rows={3} className="field min-h-24 py-2" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">Nahlásil(a) (nepovinné)</span><input name="reporter_name" maxLength={120} className="field" /></label>
        <label className="block"><span className="label">Telefon nahlašovatele</span><input name="reporter_phone" maxLength={30} className="field" /></label>
      </div>
      <DefectPhotoPicker folder={folder} onFolder={setFolder} onBusy={onBusy} note="Fotky uvidí jen členové výboru a správce." />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending || busy}>{busy ? "Nahrávám fotky…" : pending ? "Ukládám…" : "Zapsat závadu"}</button>
        {state.error && <p className="text-[14px] font-medium text-warn" role="alert">{state.error}</p>}
      </div>
    </form>
  );
}
