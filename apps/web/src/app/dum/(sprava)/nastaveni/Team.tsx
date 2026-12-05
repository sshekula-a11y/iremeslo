import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { MEMBER_ROLE } from "@/lib/svj-labels";
import { cancelInvitation, inviteMember, removeMember, setMemberRole } from "../../actions";
import { DangerButton, Field, SvjForm } from "../../SvjForm";

type Role = keyof typeof MEMBER_ROLE;
type TeamData = {
  can_manage: boolean;
  members: { user_id: string; email: string; role: Role; created_at: string; me: boolean }[];
  invitations: { id: string; email: string; role: Role; created_at: string; expires_at: string; expired: boolean }[];
};

const RoleSelect = ({ value }: { value?: Role }) => (
  <label className="block"><span className="label">Role</span>
    <select name="role" defaultValue={value ?? "vybor"} className="field">
      {Object.entries(MEMBER_ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select></label>
);

/** Výbor SVJ: členové s přístupem, pozvánky e-mailem, role a odchod. */
export async function Team({ svjId }: { svjId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("svj_team", { p_svj: svjId });
  if (error || !data) return <p className="card p-4 text-warn">Seznam členů výboru se nepodařilo načíst.</p>;
  const team = data as TeamData;
  const others = team.members.filter((m) => !m.me);
  const me = team.members.find((m) => m.me);
  return (
    <section className="card space-y-4 p-4" id="vybor">
      <div>
        <h2 className="font-display text-[18px] font-extrabold">Výbor a správce</h2>
        <p className="text-[14px] text-muted">Každý pozvaný má přístup ke všem údajům společenství. Správce navíc zve a odebírá členy a mění jejich role.</p>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line" data-testid="vybor-clenove">
        {team.members.map((m) => (
          <li key={m.user_id} className="space-y-2 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{m.email}{m.me ? " (vy)" : ""}</span>
                <span className="text-[13px] text-muted">{MEMBER_ROLE[m.role]} · od {formatDate(m.created_at.slice(0, 10))}</span>
              </span>
            </div>
            {team.can_manage && !m.me && (
              <details>
                <summary className="cursor-pointer text-[13px] font-semibold text-accent-ink">Upravit</summary>
                <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <SvjForm action={setMemberRole} submit="Změnit roli" className="space-y-2">
                    <input type="hidden" name="user" value={m.user_id} />
                    <RoleSelect value={m.role} />
                  </SvjForm>
                  <SvjForm action={removeMember} submit="Odebrat z výboru" danger={`Odebrat ${m.email}? Ztratí přístup k údajům domu.`} className="space-y-2">
                    <input type="hidden" name="user" value={m.user_id} />
                  </SvjForm>
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>

      {team.invitations.length > 0 && (
        <div className="space-y-2">
          <p className="label">Odeslané pozvánky</p>
          <ul className="divide-y divide-line rounded-xl border border-line" data-testid="vybor-pozvanky">
            {team.invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{i.email}</span>
                  <span className={`text-[13px] ${i.expired ? "text-warn" : "text-muted"}`}>{MEMBER_ROLE[i.role]} · {i.expired ? "platnost vypršela – pošlete znovu" : `čeká na přijetí, platí do ${formatDate(i.expires_at.slice(0, 10))}`}</span>
                </span>
                <form action={cancelInvitation}><input type="hidden" name="id" value={i.id} /><DangerButton label="Zrušit pozvánku" confirm={`Zrušit pozvánku pro ${i.email}?`} /></form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="border-t border-line pt-3">
        <h3 className="mb-2 font-semibold">Pozvat člena výboru nebo správce</h3>
        <SvjForm action={inviteMember} submit="Poslat pozvánku" reset testid="vybor-pozvat">
          <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
            <Field label="E-mail" name="email" type="email" required maxLength={254} autoComplete="off" />
            {team.can_manage ? <RoleSelect /> : <input type="hidden" name="role" value="vybor" />}
          </div>
          <p className="text-[13px] text-muted">Pozvánka platí 7 dní. Pozvaný se přihlásí nebo zaregistruje stejným e-mailem.</p>
        </SvjForm>
      </div>

      {me && others.length > 0 && (
        <div className="border-t border-line pt-3">
          <SvjForm action={removeMember} submit="Odejít ze společenství" className="space-y-2"
            danger="Opravdu odejít? Ztratíte přístup k údajům tohoto domu.">
            <input type="hidden" name="user" value={me.user_id} />
            <p className="text-[13px] text-muted">Odchodem ztratíte přístup k tomuto domu. Údaje zůstanou ostatním členům.</p>
          </SvjForm>
        </div>
      )}
    </section>
  );
}
