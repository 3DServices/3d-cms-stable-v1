import { useEffect, useState } from "react";
import { getCustomerRoles } from "../../../api";
import type { CustomerRole } from "../../../api";

/**
 * The OLIWA team roles, shown read-only on the Roles tab. They are fixed by
 * the platform: a customer login's permissions never come from a role's
 * permission set, so there is nothing to edit here. They are given to a
 * customer's logins from the user's detail panel or the Create User wizard.
 */
export function CustomerRolesCard() {
  const [roles, setRoles] = useState<CustomerRole[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getCustomerRoles()
      .then((res) => { if (live) setRoles(res.data ?? []); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E9EDEF]">
        <div className="font-black text-[13px] text-[#111B21]">OLIWA team roles</div>
        <div className="text-[11px] text-[#667781] mt-0.5">
          Fixed by the platform for customer logins. Give them on the Client Teams tab, from a customer user's detail panel, or when creating a Customer user.
        </div>
      </div>
      {failed ? (
        <div className="px-4 py-4 text-[12px] text-[#DC2626]">Couldn't load the OLIWA team roles.</div>
      ) : roles === null ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">Loading...</div>
      ) : (
        <table className="w-full text-[12px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E9EDEF]">
              {["Role", "Stored as", "Manages team", "What it can do"].map((h) => (
                <th key={h} className="text-left px-3 py-2 font-black text-[#667781]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.role} className="border-b border-[#E9EDEF] last:border-0">
                <td className="px-3 py-2.5 font-black text-[#111B21]">{r.label}</td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-[#667781]">{r.role}</td>
                <td className="px-3 py-2.5 text-[#111B21]">{r.manages_team ? "Yes" : "No"}</td>
                <td className="px-3 py-2.5 text-[#667781]">{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
