import { Fragment, useCallback, useEffect, useState } from "react";
import { getClientDrivers, getClientScorecards, getDriverPhoto } from "../../../api/services/monitor.service";
import type { DriverStatus, MonitorDriver, MonitorScorecards } from "../../../api/types/monitor.types";
import { titleCase, when } from "../format";
import { PhotoViewer } from "./PhotoViewer";

const STATUS_STYLE: Record<DriverStatus, string> = {
  active: "bg-[#E7FFEF] text-[#075E54]",
  suspended: "bg-[#FFFBEB] text-[#92400E]",
  blacklisted: "bg-[#FDECEC] text-[#B00020]",
  inactive: "bg-[#F0F2F5] text-[#667781]",
};

const PERMIT_STYLE = {
  valid: "text-[#111B21]",
  expiring: "text-[#92400E] font-black",
  expired: "text-[#B00020] font-black",
};

type StatusFilter = "all" | DriverStatus | "permit";

interface Props {
  clientUid: string;
  reloadSignal: number;
  onClientName?: (clientUid: string, name: string) => void;
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-black text-[#667781] uppercase tracking-wide">{label}</div>
      <div className="text-[12px] text-[#111B21] break-words">{value || "—"}</div>
    </div>
  );
}

/** One client's drivers, with every detail the client recorded, and their scores. Read-only. */
export function ClientDriversTab({ clientUid, reloadSignal, onClientName }: Props) {
  const [drivers, setDrivers] = useState<MonitorDriver[] | null>(null);
  const [scores, setScores] = useState<MonitorScorecards | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [photoOf, setPhotoOf] = useState<MonitorDriver | null>(null);

  useEffect(() => {
    let live = true;
    getClientDrivers(clientUid)
      .then((res) => {
        if (!live) return;
        setDrivers(res.data?.drivers ?? []);
        setError(null);
        if (res.data?.client_name) onClientName?.(clientUid, res.data.client_name);
      })
      .catch((err) => {
        const e = err as { apiMessage?: string; message?: string } | null;
        if (live) setError(e?.apiMessage ?? e?.message ?? "Couldn't load the drivers.");
      });
    getClientScorecards(clientUid)
      .then((res) => { if (live) setScores(res.data ?? null); })
      .catch(() => { if (live) setScores(null); });
    return () => { live = false; };
  }, [clientUid, reloadSignal, onClientName]);

  const loadPhoto = useCallback(
    () => (photoOf ? getDriverPhoto(clientUid, photoOf.driver_uid) : Promise.resolve(null)),
    [clientUid, photoOf],
  );

  if (error) return <div className="bg-white border border-[#E9EDEF] rounded-xl px-4 py-4 text-[12px] text-[#DC2626] font-black">{error}</div>;
  if (drivers === null) return <div className="bg-white border border-[#E9EDEF] rounded-xl px-4 py-4 text-[12px] text-[#667781]">Loading drivers...</div>;

  const permitProblem = (d: MonitorDriver) =>
    d.permit_state !== "valid" && (d.status === "active" || d.status === "suspended");
  const count = (f: StatusFilter) =>
    f === "all" ? drivers.length : f === "permit" ? drivers.filter(permitProblem).length : drivers.filter((d) => d.status === f).length;
  const q = query.trim().toLowerCase();
  const shown = drivers.filter((d) =>
    (filter === "all" || (filter === "permit" ? permitProblem(d) : d.status === filter))
    && (!q || [d.full_name, d.phone, d.permit_number, d.employee_number, d.national_id, d.vehicle_name]
      .some((v) => (v ?? "").toLowerCase().includes(q))));
  const scoreOf = new Map((scores?.drivers ?? []).map((s) => [s.driver_uid, s]));
  const filters: { key: StatusFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "suspended", label: "Suspended" },
    { key: "blacklisted", label: "Blacklisted" },
    { key: "inactive", label: "Inactive" },
    { key: "permit", label: "Permit expiring or expired" },
  ];

  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E9EDEF] flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <button key={f.key} onClick={() => setFilter(f.key)}
              className={`h-7 px-2.5 rounded-full text-[10px] font-black border-none cursor-pointer ${
                filter === f.key ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#667781] hover:bg-[#E9EDEF]"}`}>
              {f.label} ({count(f.key)})
            </button>
          ))}
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, phone, permit, ID, vehicle"
          className="ml-auto h-8 w-[240px] rounded-lg border border-[#E9EDEF] px-3 text-[12px] outline-none" />
      </div>
      {scores && (
        <div className="px-4 py-1.5 border-b border-[#E9EDEF] text-[10px] text-[#667781]">
          Scores for {scores.start_date.replace(/-/g, "/")} to {scores.end_date.replace(/-/g, "/")}; every driver starts at {scores.start_score}.
        </div>
      )}

      {shown.length === 0 ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">{drivers.length === 0 ? "This client has no drivers." : "No drivers match."}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E9EDEF]">
                {["", "Driver", "Status", "Phone", "Permit", "Expires", "Vehicle", "Score", ""].map((h, i) => (
                  <th key={i} className="text-left px-3 py-2 font-black text-[#667781] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => {
                const open = expanded === d.driver_uid;
                const score = scoreOf.get(d.driver_uid);
                return (
                  <Fragment key={d.driver_uid}>
                    <tr className="border-b border-[#E9EDEF] hover:bg-[#F8FAFC]">
                      <td className="px-3 py-2">
                        {d.has_photo ? (
                          <button onClick={() => setPhotoOf(d)} title="See photo"
                            className="w-8 h-8 rounded-full bg-[#EAF7F3] text-[#075E54] text-[11px] font-black border-none cursor-pointer">
                            {d.full_name.charAt(0).toUpperCase()}
                          </button>
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-[#F0F2F5] text-[#667781] text-[11px] font-black grid place-items-center">
                            {d.full_name.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-black text-[#111B21]">{d.full_name}</div>
                        <div className="text-[10px] text-[#667781]">{d.employee_number ? `No. ${d.employee_number}` : ""}{d.home_branch ? ` · ${d.home_branch}` : ""}</div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${STATUS_STYLE[d.status]}`}>{titleCase(d.status)}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{d.phone || "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px]">
                        {d.permit_number || "—"}
                        {d.permit_classes.length > 0 && <span className="text-[#667781] font-sans"> ({d.permit_classes.join(", ")})</span>}
                      </td>
                      <td className={`px-3 py-2 whitespace-nowrap ${PERMIT_STYLE[d.permit_state]}`}>
                        {when(d.permit_expiry, false)}
                        {d.permit_state !== "valid" && <span className="block text-[10px]">{d.permit_state === "expired" ? "Expired" : "Expiring soon"}</span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{d.vehicle_name || <span className="text-[#667781]">No vehicle</span>}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {score?.score != null ? (
                          <span title={score.grade_label}><span className="font-black">{score.score}</span>{score.grade ? ` (${score.grade})` : ""}</span>
                        ) : <span className="text-[#667781]">{score ? "Did not drive" : "—"}</span>}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button onClick={() => setExpanded(open ? null : d.driver_uid)} aria-expanded={open}
                          className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#075E54] cursor-pointer whitespace-nowrap">
                          {open ? "Hide" : "All details"}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="border-b border-[#E9EDEF] bg-[#F8FAFC]">
                        <td colSpan={9} className="px-4 py-3">
                          <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                            <Field label="National ID" value={d.national_id} />
                            <Field label="iButton" value={d.ibutton_id} />
                            <Field label="Emergency contact" value={[d.emergency_name, d.emergency_phone].filter(Boolean).join(" · ")} />
                            <Field label="Home branch" value={d.home_branch} />
                            <Field label="On this vehicle since" value={when(d.assigned_at)} />
                            <Field label="Vehicle IMEI" value={d.current_imei} />
                            <Field label="Registered" value={when(d.created_at, false)} />
                            <Field label="Status reason" value={d.status_reason} />
                            {score && <Field label="Score" value={score.score != null
                              ? `${score.score} — ${score.grade_label}; ${score.violation_count} violation${score.violation_count === 1 ? "" : "s"}, ${score.deducted} points off`
                              : score.grade_label} />}
                            <div className="col-span-2 md:col-span-3"><Field label="Notes" value={d.notes} /></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {photoOf && <PhotoViewer title={`${photoOf.full_name}`} load={loadPhoto} onClose={() => setPhotoOf(null)} />}
    </div>
  );
}
