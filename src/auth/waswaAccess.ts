/**
 * waswaAccess — who may open the Waswa AI Console (/ai).
 *
 * Mirrors the backend's rule (navas-core-apis endpoints/waswa_answers.caller
 * and globals.is_internal_account):
 *   - only 3D Services staff accounts, i.e. an internal account type, and
 *     never a customer role or customer account type;
 *   - platform admins (super_admin / system, or a system_account) always;
 *   - anyone else only if their role grants waswa.review, the permission
 *     every console screen needs.
 *
 * "admin" is also the role a CUSTOMER organisation's own administrator has,
 * and the role NAME alone no longer grants anything: internal admins get the
 * console through their role's waswa.* grants (migration 063).
 *
 * This decides what the menu shows. The backend applies the same rule to
 * every console request, so hiding or showing a link never grants access.
 */

/** The navigation key the menu and the /ai route check. */
export const WASWA_CONSOLE_PERMISSION = "ai.view";

const PLATFORM_ADMIN_ROLES = ["super_admin", "system"];
const CUSTOMER_ROLES = ["customer", "customer_tracker"];
const CUSTOMER_ACCOUNT_TYPES = ["client", "customer", "customer_tracker"];
const INTERNAL_ACCOUNT_TYPES = ["inhouse", "admin", "operator", "system_account"];
const WASWA_REVIEW = "waswa.review";

export function canOpenWaswaConsole(
  role: string | null | undefined,
  accountType: string | null | undefined,
  permissions: readonly string[],
): boolean {
  const r = (role ?? "").trim();
  const type = (accountType ?? "").trim().toLowerCase();
  if (CUSTOMER_ROLES.includes(r.toLowerCase()) || CUSTOMER_ACCOUNT_TYPES.includes(type)) {
    return false;
  }
  if (!INTERNAL_ACCOUNT_TYPES.includes(type)) return false;
  if (PLATFORM_ADMIN_ROLES.includes(r) || type === "system_account") return true;
  return permissions.includes(WASWA_REVIEW);
}
