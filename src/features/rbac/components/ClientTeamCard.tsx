import { useCallback, useEffect, useState } from "react";
import { assignUserRole, getClientTeam } from "../../../api";
import type { ClientTeam, ClientTeamMember } from "../../../api";
import { useAuth } from "../../../auth/AuthContext";
import { PermissionGate } from "../../../auth/PermissionGate";

interface Props {
  /** The client (account root) whose team to show. */
  clientUid: string;
  /** Bump to reload the team (the page's Refresh button). */
  reloadSignal?: number;
  /** Called after a role changes here, so the page can refresh its lists. */
  onChanged: () => void;
}

function errorMessage(err: unknown, fallback: string): string {
  const e = err as { apiMessage?: string; message?: string } | null;
  return e?.apiMessage ?? e?.message ?? fallback;
}

function shortDate(value?: string | null): string {
  if (!value) return "Never";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value.slice(0, 10) : d.toLocaleDateString();
}

/**
 * A customer's whole team, as their Administrators see it on the OLIWA Team
 * page, with each login's role. Staff with rbac.manage can change a role here;
 * the API applies the same rules as the console (customer roles only, and
 * never leaving the company without an active administrator).
 */
export function ClientTeamCard({ clientUid, reloadSignal = 0, onChanged }: Props) {
  const { state: { accountUid } } = useAuth();
  const [team, setTeam] = useState<ClientTeam | null>(null);
  // Keyed by client, so a stale result never shows under another client.
  const [loadError, setLoadError] = useState<{ uid: string; msg: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [newRole, setNewRole] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    let live = true;
    getClientTeam(clientUid)
      .then((res) => { if (live) { setTeam(res.data); setLoadError(null); } })
      .catch((err) => { if (live) setLoadError({ uid: clientUid, msg: errorMessage(err, "Couldn't load this client's team.") }); });
    return () => { live = false; };
  }, [clientUid, reloadKey, reloadSignal]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const shown = team && team.client_uid === clientUid ? team : null;
  const error = loadError && loadError.uid === clientUid ? loadError.msg : null;

  async function save(member: ClientTeamMember) {
    if (!newRole || newRole === member.role) return;
    setSaving(true);
    setFeedback(null);
    try {
      await assignUserRole(member.account_uid, { role_name: newRole, updated_by: accountUid ?? "system" });
      const label = shown?.roles.find((r) => r.role === newRole)?.label ?? newRole;
      setFeedback({ type: "success", msg: `${member.display_name} is now ${label}.` });
      setEditingUid(null);
      reload();
      onChanged();
    } catch (err) {
      setFeedback({ type: "error", msg: errorMessage(err, "Couldn't change the role.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E9EDEF] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-black text-[#667781] uppercase tracking-wide">OLIWA Team</div>
          <div className="font-black text-[14px] text-[#111B21] truncate">
            {shown ? shown.client_name : error ? "--" : "Loading..."}
          </div>
        </div>
        {shown && (
          <div className="shrink-0 flex items-center gap-2 text-[10px] font-black">
            <span className="px-2 py-0.5 rounded-full bg-[#F0F2F5] text-[#667781]">
              {shown.members.length} login{shown.members.length === 1 ? "" : "s"}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${shown.active_admins === 0 ? "bg-[#FFFBEB] text-[#92400E]" : "bg-[#EAF7F3] text-[#075E54]"}`}>
              {shown.active_admins} active administrator{shown.active_admins === 1 ? "" : "s"}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-3">
        {error ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
            <span className="text-[12px] text-[#DC2626] font-black">{error}</span>
            <button onClick={reload} className="h-7 px-3 rounded-md border border-[#FECACA] bg-white text-[11px] font-black text-[#DC2626] cursor-pointer">
              Retry
            </button>
          </div>
        ) : !shown ? (
          <div className="text-[12px] text-[#667781]">Loading team...</div>
        ) : (
          <>
            {shown.active_admins === 0 && shown.members.length > 0 && (
              <div className="px-3 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#92400E]">
                This company has no active administrator, so nobody can manage its team from OLIWA.
                Make one of its logins an Administrator.
              </div>
            )}

            {feedback && (
              <div className={`px-3 py-2 rounded-lg text-[11px] font-black ${
                feedback.type === "success"
                  ? "bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]"
                  : "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
              }`}>
                {feedback.msg}
              </div>
            )}

            {shown.members.length === 0 ? (
              <div className="text-[12px] text-[#667781]">This client has no logins yet.</div>
            ) : (
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E9EDEF]">
                    {["Name", "Username", "Role", "Status", "Last login", ""].map((h, i) => (
                      <th key={i} className="text-left px-3 py-2 font-black text-[#667781]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.members.map((m) => (
                    <tr key={m.account_uid} className="border-b border-[#E9EDEF] last:border-0 align-top">
                      <td className="px-3 py-2.5">
                        <div className="font-black text-[#111B21]">{m.display_name}</div>
                        {m.email && <div className="text-[10px] text-[#667781]">{m.email}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-[#667781]">@{m.username}</td>
                      <td className="px-3 py-2.5">
                        {editingUid !== m.account_uid ? (
                          <span
                            title={m.is_team_role ? undefined : "Older role. It still works; change it to a team role when convenient."}
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                              m.is_team_role ? "bg-[#EAF7F3] text-[#075E54]" : "bg-[#FFFBEB] text-[#92400E]"
                            }`}
                          >
                            {m.role_label}{m.is_team_role ? "" : " (older role)"}
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1.5 min-w-[200px]">
                            <select
                              value={newRole}
                              onChange={(e) => setNewRole(e.target.value)}
                              className="h-8 px-2 rounded-md border border-[#E9EDEF] text-[12px] text-[#111B21] bg-white outline-none focus:border-[#128C7E]"
                            >
                              <option value="">-- Choose a role --</option>
                              {shown.roles.map((r) => (
                                <option key={r.role} value={r.role}>{r.label}</option>
                              ))}
                            </select>
                            {newRole && (
                              <div className="text-[10px] text-[#667781]">
                                {shown.roles.find((r) => r.role === newRole)?.description}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`text-[11px] font-black ${m.status === "active" ? "text-[#059669]" : "text-[#DC2626]"}`}>
                          {m.status || "--"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[#667781]">{shortDate(m.last_login_at)}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <PermissionGate permission="rbac.manage">
                          {editingUid !== m.account_uid ? (
                            <button
                              onClick={() => { setEditingUid(m.account_uid); setNewRole(m.is_team_role ? m.role : ""); setFeedback(null); }}
                              className="text-[11px] font-black text-[#128C7E] bg-transparent border-none p-0 cursor-pointer hover:underline"
                            >
                              Change role
                            </button>
                          ) : (
                            <div className="flex gap-2 justify-end">
                              <button
                                onClick={() => save(m)}
                                disabled={saving || !newRole || newRole === m.role}
                                className="h-7 px-3 rounded-md bg-[#128C7E] text-white text-[11px] font-black border-none cursor-pointer hover:bg-[#0D7466] disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {saving ? "Saving..." : "Save"}
                              </button>
                              <button
                                onClick={() => setEditingUid(null)}
                                className="h-7 px-3 rounded-md border border-[#E9EDEF] bg-white text-[11px] text-[#667781] cursor-pointer hover:bg-[#F0F2F5]"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </PermissionGate>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </div>
  );
}
