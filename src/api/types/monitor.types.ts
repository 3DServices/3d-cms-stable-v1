/**
 * monitor.types.ts — staff monitoring of clients' drivers and fuel refills
 * (navas-core-apis endpoints/staff_monitor.py). Read-only.
 */

export interface MonitorDriverCounts {
  total: number;
  active: number;
  suspended: number;
  blacklisted: number;
  inactive: number;
  active_without_vehicle: number;
  permits_expiring: number;
  permits_expired: number;
}

export interface MonitorFuelCounts {
  refills: number;
  litres: number;
  cost: number;
  flagged: number;
  open_reviews: number;
  confirmed_losses: number;
  last_refill_at: string | null;
}

export interface MonitorClientRow {
  client_uid: string;
  client_name: string;
  drivers: MonitorDriverCounts;
  fuel: MonitorFuelCounts;
  /** Confirmed losses + open reviews + expired and expiring permits. */
  attention: number;
}

export interface MonitorOverview {
  days: number;
  from: string;
  to: string;
  clients: MonitorClientRow[];
}

export type MonitorAlertKind =
  | "fuel_refill"
  | "fuel_refill_flagged"
  | "fuel_loss"
  | "fuel_refill_voided"
  | "permit_expiring"
  | "permit_expired";

export type MonitorSeverity = "info" | "warn" | "alarm";

export interface FuelFlag {
  code: string;
  kind: "discrepancy" | "notice";
  message: string;
}

export interface MonitorAlert {
  id: string;
  kind: MonitorAlertKind;
  severity: MonitorSeverity;
  /** EAT, no offset. */
  at: string;
  client_uid: string;
  client_name: string;
  driver_uid: string | null;
  driver_name: string | null;
  device_imei: string | null;
  vehicle_name: string | null;
  detail: string | null;
  // Fuel alerts
  issue_uid?: string;
  litres?: number | null;
  total_cost?: number | null;
  issued_at?: string | null;
  flags?: FuelFlag[];
  // Permit alerts
  permit_expiry?: string;
  days_left?: number;
}

export interface MonitorAlerts {
  since: string;
  /** Server time (EAT): send it back as `since` to get only newer alerts. */
  now: string;
  alerts: MonitorAlert[];
}

export type DriverStatus = "active" | "suspended" | "blacklisted" | "inactive";

export interface MonitorDriver {
  driver_uid: string;
  full_name: string;
  phone: string | null;
  permit_number: string | null;
  permit_expiry: string | null;
  permit_state: "valid" | "expiring" | "expired";
  permit_classes: string[];
  ibutton_id: string | null;
  national_id: string | null;
  employee_number: string | null;
  has_photo: boolean;
  emergency_name: string | null;
  emergency_phone: string | null;
  home_branch: string | null;
  notes: string | null;
  status: DriverStatus;
  status_reason: string | null;
  current_imei: string | null;
  vehicle_name: string | null;
  assigned_at: string | null;
  created_at: string | null;
}

export interface MonitorDrivers {
  client_uid: string;
  client_name: string;
  drivers: MonitorDriver[];
}

export interface MonitorScorecard {
  driver_uid: string;
  full_name: string;
  status: DriverStatus;
  /** null: did not drive in the period, so not scored. */
  score: number | null;
  grade: string | null;
  grade_label: string;
  deducted: number;
  violation_count: number;
  rank: number | null;
}

export interface MonitorScorecards {
  /** DD-MM-YYYY */
  start_date: string;
  end_date: string;
  start_score: number;
  drivers: MonitorScorecard[];
}

export type FuelReview = "none" | "open" | "explained" | "confirmed_loss";

export interface MonitorFuelIssue {
  issue_uid: string;
  device_imei: string;
  vehicle_name: string;
  driver_uid: string | null;
  driver_name: string | null;
  issued_at: string | null;
  fuel_type: string | null;
  litres: number | null;
  unit_price: number | null;
  total_cost: number | null;
  full_tank: boolean;
  odometer_km: number | null;
  station_name: string | null;
  receipt_number: string | null;
  voucher_number: string | null;
  payment_method: string | null;
  notes: string | null;
  has_receipt: boolean;
  km_per_l: number | null;
  flags: FuelFlag[];
  review_state: FuelReview;
  review_note: string | null;
  reviewed_at: string | null;
  voided: boolean;
  void_reason: string | null;
}

export interface MonitorFuelIssues {
  client_uid: string;
  client_name: string;
  issues: MonitorFuelIssue[];
}

export interface MonitorFuelVehicle {
  device_imei: string;
  vehicle_name: string;
  issues: number;
  litres: number;
  cost: number;
  open_reviews: number;
  flagged: number;
  km_per_l: number | null;
  baseline_km_per_l: number | null;
  excess_litres: number | null;
  excess_cost: number | null;
}

export interface MonitorFuelSummary {
  from: string;
  to: string;
  totals: { issues: number; litres: number; cost: number; open_reviews: number; excess_cost: number };
  vehicles: MonitorFuelVehicle[];
}

export interface MonitorFuelFilters {
  from?: string;
  to?: string;
  review?: "" | "open" | "explained" | "confirmed_loss" | "reviewed";
  voided?: "include";
}
