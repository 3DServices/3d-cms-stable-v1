/** Labels and number/date formats shared by the Driver & Fuel Monitor. */
import type { FuelReview, MonitorAlert, MonitorAlertKind, MonitorSeverity } from "../../api/types/monitor.types";

export const KIND_LABEL: Record<MonitorAlertKind, string> = {
  fuel_refill: "Fuel refill",
  fuel_refill_flagged: "Flagged fuel refill",
  fuel_loss: "Fuel loss confirmed",
  fuel_refill_voided: "Fuel refill voided",
  permit_expiring: "Permit expiring",
  permit_expired: "Permit expired",
};

export const SEVERITY_STYLE: Record<MonitorSeverity, string> = {
  info: "bg-[#E7F3FF] text-[#1D4ED8]",
  warn: "bg-[#FFFBEB] text-[#92400E]",
  alarm: "bg-[#FDECEC] text-[#B00020]",
};

export const REVIEW_LABEL: Record<FuelReview, string> = {
  none: "No review needed",
  open: "Waiting for review",
  explained: "Explained",
  confirmed_loss: "Loss confirmed",
};

export const REVIEW_STYLE: Record<FuelReview, string> = {
  none: "bg-[#F0F2F5] text-[#667781]",
  open: "bg-[#FFFBEB] text-[#92400E]",
  explained: "bg-[#E7FFEF] text-[#075E54]",
  confirmed_loss: "bg-[#FDECEC] text-[#B00020]",
};

export function alertTitle(a: MonitorAlert): string {
  if (a.kind === "permit_expiring" && a.days_left !== undefined) {
    const d = a.days_left;
    return d === 0 ? "Permit expires today" : `Permit expires in ${d} day${d === 1 ? "" : "s"}`;
  }
  return KIND_LABEL[a.kind];
}

/** One line under the title: who and what. */
export function alertSummary(a: MonitorAlert): string {
  const parts: string[] = [];
  if (a.kind.startsWith("fuel")) {
    if (a.litres != null) parts.push(`${litres(a.litres)} L`);
    if (a.total_cost != null) parts.push(ugx(a.total_cost));
  }
  if (a.driver_name) parts.push(a.driver_name);
  if (a.vehicle_name) parts.push(a.vehicle_name);
  return parts.join(" · ");
}

export function ugx(n: number | null | undefined): string {
  if (n == null) return "—";
  return `UGX ${Math.round(n).toLocaleString("en-US")}`;
}

export function litres(n: number | null | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/** The API's times are East Africa Time with no offset: show them as they are. */
export function when(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const date = `${day} ${months[m - 1]} ${y}`;
  return withTime && t ? `${date}, ${t.slice(0, 5)}` : date;
}

export function titleCase(s: string | null | undefined): string {
  if (!s) return "—";
  return s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
