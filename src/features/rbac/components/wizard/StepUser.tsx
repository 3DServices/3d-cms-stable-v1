import React, { useEffect, useState } from "react";
import { createUser, getAllRoles, getAllClients, getClientTeam, getCustomerRoles } from "../../../../api";
import type { RbacRole, Client, CustomerRole } from "../../../../api";
import { isCustomerRole } from "../../customerRoles";
import { useAuth } from "../../../../auth/AuthContext";
import { MSection, Field, StepSuccessBanner, ErrorBanner, INPUT_CLS, SELECT_CLS, BTN_PRIMARY } from "./WizardShared";

interface Props {
  preSelectedRoleName?: string;
  onSuccess: (userUid?: string) => void;
  onClose: () => void;
  onNext: () => void;
  /** When "full", hides Role & Billing section and changes submit to "Proceed to Assign Role" */
  mode?: "full" | "quick";
}

export function StepUser({ preSelectedRoleName, onSuccess, onClose, onNext, mode = "quick" }: Props) {
  const { state: { accountUid, accountRoot } } = useAuth();
  const [accountName, setAccountName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState("Inhouse");
  const [assignedRole, setAssignedRole] = useState(preSelectedRoleName ?? "");
  const [billingType, setBillingType] = useState("per_month");

  const [organization, setOrganization] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);

  const [roles, setRoles] = useState<RbacRole[]>([]);
  // OLIWA team roles, for Customer logins (fixed by the platform, not in roles)
  const [customerRoles, setCustomerRoles] = useState<CustomerRole[]>([]);
  const [customerRole, setCustomerRole] = useState("customer_tracker");
  const [rolesLoading, setRolesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Fetch roles for the dropdown
  useEffect(() => {
    setRolesLoading(true);
    getAllRoles("engine")
      .then((res) => {
        // Staff roles only: customer roles are offered for Customer logins.
        const staffRoles = (res.data ?? []).filter((r) => !isCustomerRole(r.role_name));
        setRoles(staffRoles);
        // Set default role: pre-selected from previous step, or first available
        if (preSelectedRoleName) {
          setAssignedRole(preSelectedRoleName);
        } else if (staffRoles.length > 0 && !assignedRole) {
          setAssignedRole(staffRoles[0].role_name);
        }
      })
      .catch(() => {})
      .finally(() => setRolesLoading(false));
    getCustomerRoles()
      .then((res) => setCustomerRoles(res.data ?? []))
      .catch(() => {});
  }, []);

  // Fetch clients when account type is "Customer"
  useEffect(() => {
    if (accountType !== "Customer") {
      setClients([]);
      setOrganization("");
      return;
    }
    setClientsLoading(true);
    getAllClients()
      .then((res) => {
        const list = res.data ?? [];
        setClients(list);
        if (list.length > 0) setOrganization(list[0].client_uid);
      })
      .catch(() => {})
      .finally(() => setClientsLoading(false));
  }, [accountType]);

  // A company's first login is its Original login; anyone added after that
  // starts as a Viewer. Staff can pick another role before creating.
  useEffect(() => {
    if (accountType !== "Customer" || !organization) return;
    let live = true;
    getClientTeam(organization)
      .then((res) => { if (live) setCustomerRole((res.data?.members ?? []).length === 0 ? "customer_tracker" : "client_viewer"); })
      .catch(() => {});
    return () => { live = false; };
  }, [accountType, organization]);

  const isCustomer = accountType === "Customer";
  const roleToCreate = isCustomer ? customerRole : assignedRole;
  const chosenCustomerRole = customerRoles.find((r) => r.role === customerRole);

  async function handleSubmit() {
    if (!accountName.trim() || !username.trim() || !email.trim() || !password.trim()) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const rootAccount = accountType === "Customer" && organization
        ? organization   // client_uid from the dropdown
        : (accountRoot ?? "engine");

      const res = await createUser({
        account_name: accountName.trim(),
        username: username.trim(),
        account_type: accountType === "Customer" ? "client" : accountType,
        assigned_role: roleToCreate,
        email: email.trim(),
        password,
        root_account: rootAccount,
        author: accountUid ?? "engine",
        billing_type: billingType,
      });
      const uid = res.data?.account_uid;
      if (mode === "full") {
        setSuccess(`User "${accountName.trim()}" created successfully.`);
      } else {
        setSuccess(`User "${accountName.trim()}" created successfully with role "${isCustomer ? chosenCustomerRole?.label ?? roleToCreate : roleToCreate}".`);
      }
      onSuccess(uid);
    } catch (err: any) {
      setError(err?.apiMessage ?? err?.message ?? "Failed to create user");
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = accountName.trim() && username.trim() && email.trim() && password.trim()
    && roleToCreate && !submitting
    && (accountType !== "Customer" || organization);

  return (
    <div>
      {success && (
        <StepSuccessBanner
          message={success}
          nextLabel="Proceed to Assign Role"
          onNext={onNext}
          onClose={onClose}
        />
      )}
      {error && <ErrorBanner message={error} />}

      <MSection title="Account Details">
        <div className="flex flex-col gap-3">
          <Field label="Full Name" required>
            <input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder="e.g. Anthony Kiwanuka" className={INPUT_CLS} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Username" required>
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. Kiwanukanthony" className={INPUT_CLS} />
            </Field>
            <Field label="Email" required>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. user@example.com" className={INPUT_CLS} />
            </Field>
          </div>
          <Field label="Password" required>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" className={INPUT_CLS} />
          </Field>
        </div>
      </MSection>

      <MSection title={mode === "full" ? "Account Settings" : "Role & Billing"}>
        <div className="flex flex-col gap-3">
          <div className={`grid gap-3 ${mode === "full" ? "grid-cols-2" : "grid-cols-2"}`}>
            <Field label="Account Type" required>
              <select value={accountType} onChange={(e) => setAccountType(e.target.value)} className={SELECT_CLS}>
                <option value="Inhouse">Inhouse</option>
                <option value="Customer">Customer</option>
              </select>
            </Field>
            <Field label="Assigned Role" required>
              {isCustomer ? (
                customerRoles.length === 0 ? (
                  <div className="w-full h-9 px-3 rounded-lg border border-[#E9EDEF] text-[12px] text-[#667781] bg-white flex items-center">Loading roles...</div>
                ) : (
                  <select value={customerRole} onChange={(e) => setCustomerRole(e.target.value)} className={SELECT_CLS}>
                    {customerRoles.map((r) => (
                      <option key={r.role} value={r.role}>{r.label}</option>
                    ))}
                  </select>
                )
              ) : rolesLoading ? (
                <div className="w-full h-9 px-3 rounded-lg border border-[#E9EDEF] text-[12px] text-[#667781] bg-white flex items-center">Loading roles...</div>
              ) : (
                <select value={assignedRole} onChange={(e) => setAssignedRole(e.target.value)} className={SELECT_CLS}>
                  {roles.map((r) => (
                    <option key={r.role_uid} value={r.role_name}>{r.role_name}</option>
                  ))}
                </select>
              )}
              {isCustomer && chosenCustomerRole && (
                <div className="text-[10px] text-[#667781] mt-1">{chosenCustomerRole.description}</div>
              )}
            </Field>
            <Field label="Billing Type" required>
              <select value={billingType} onChange={(e) => setBillingType(e.target.value)} className={SELECT_CLS}>
                <option value="per_month">Per Month</option>
                <option value="per_year">Per Year</option>
                <option value="per_unit">Per Unit</option>
                <option value="prepaid">Prepaid</option>
              </select>
            </Field>
          </div>

          {/* Organization dropdown — visible only for Customer accounts */}
          {accountType === "Customer" && (
            <Field label="Organization" required>
              {clientsLoading ? (
                <div className="w-full h-9 px-3 rounded-lg border border-[#E9EDEF] text-[12px] text-[#667781] bg-white flex items-center">Loading clients...</div>
              ) : clients.length === 0 ? (
                <div className="w-full h-9 px-3 rounded-lg border border-[#FFD6D6] text-[12px] text-[#B00020] bg-white flex items-center">No clients found</div>
              ) : (
                <select value={organization} onChange={(e) => setOrganization(e.target.value)} className={SELECT_CLS}>
                  {clients.map((c) => (
                    <option key={c.client_uid} value={c.client_uid}>
                      {c.client_name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
        </div>
      </MSection>

      <div className="flex justify-end">
        <button onClick={handleSubmit} disabled={!canSubmit} className={BTN_PRIMARY}>
          {submitting ? "Creating..." : mode === "full" ? "Proceed to Assign Role" : "Create User"}
        </button>
      </div>
    </div>
  );
}
