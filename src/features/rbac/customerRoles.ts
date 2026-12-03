/**
 * OLIWA customer team roles, as the CMS shows them.
 *
 * A customer's login (account type "client" / "Customer") holds one of these
 * roles; a staff login never does. They are fixed by the platform
 * (navas-core-apis endpoints/customer_roles.py), not stored in dll_roles, so
 * they don't appear in getAllRoles(). The full list with descriptions comes
 * from getCustomerRoles(); the labels here are for tables, which show many
 * users at once without fetching it.
 */

export const CUSTOMER_ROLE_LABELS: Record<string, string> = {
  customer_tracker: "Original login",
  client_admin: "Administrator",
  client_operator: "Operator",
  client_viewer: "Viewer",
};

export function isCustomerAccountType(accountType?: string | null): boolean {
  const t = (accountType ?? "").trim().toLowerCase();
  return t === "client" || t === "customer" || t === "customer_tracker";
}

export function isCustomerRole(role?: string | null): boolean {
  return (role ?? "").trim().toLowerCase() in CUSTOMER_ROLE_LABELS;
}

/** "Operator" for client_operator; any other role as stored. */
export function roleLabel(role?: string | null): string {
  const r = (role ?? "").trim();
  return CUSTOMER_ROLE_LABELS[r.toLowerCase()] ?? (r || "--");
}
