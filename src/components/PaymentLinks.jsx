// src/components/PaymentLinks.jsx
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Download,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCcw,
  ExternalLink,
  Check,
} from "lucide-react";
import Spinner from "./Spinner";

/* ---------- Small UI bits ---------- */
function Chip({ active, children, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-md border px-3 h-9 text-sm transition-colors ${
        active
          ? "bg-gray-200 border-gray-400 text-gray-800"
          : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
      }`}
    >
      {Icon ? <Icon size={14} /> : null}
      {children}
    </button>
  );
}
function Badge({ tone = "default", children }) {
  const map =
    tone === "success"
      ? "bg-green-50 text-green-700 border-green-200"
      : tone === "warning"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : tone === "danger"
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : "bg-gray-100 text-gray-700 border-gray-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${map}`}
    >
      {children}
    </span>
  );
}
function Meta({ label, value }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-gray-500">{label}</div>
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800">
        {value}
      </div>
    </div>
  );
}

/* ---------- Helpers ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const formatINR = (n) =>
  typeof n === "number"
    ? `₹${n.toLocaleString("en-IN")}`
    : n
    ? `₹${Number(n || 0).toLocaleString("en-IN")}`
    : "₹0";
const fmtDate = (ms) =>
  ms
    ? new Date(ms).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
    : "—";
// normalize created time from API row (supports old/new shapes)
function createdMs(row) {
  if (row.created_at_ms) return row.created_at_ms;
  if (
    row.createdAt &&
    typeof row.createdAt === "object" &&
    row.createdAt.seconds
  ) {
    // Firestore Timestamp object
    return row.createdAt.seconds * 1000;
  }
  if (row.createdAt) {
    // ISO string or ms
    const t = Date.parse(row.createdAt);
    if (!Number.isNaN(t)) return t;
    if (!isNaN(Number(row.createdAt))) return Number(row.createdAt);
  }
  if (row.created) {
    const t = Date.parse(row.created);
    if (!Number.isNaN(t)) return t;
  }
  if (row.created_at) {
    const t = Date.parse(row.created_at);
    if (!Number.isNaN(t)) return t;
  }
  return null;
}
const ymdFromMs = (ms) => {
  if (!ms && ms !== 0) return "";
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
const isWithinDays = (row, days) => {
  const d = createdMs(row);
  if (!d) return false;
  const now = Date.now();
  const diff = (now - d) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= days;
};
const inRange = (row, fromYMD, toYMD) => {
  const ms = createdMs(row);
  if (ms == null) return false;
  const d = new Date(ms);
  const f = fromYMD ? new Date(fromYMD) : null;
  const t = toYMD ? new Date(toYMD) : null;
  if (f && d < f) return false;
  if (t && d > t) return false;
  return true;
};
const isPaidStatus = (s) =>
  ["paid", "partially_paid"].includes(String(s || "").toLowerCase());
const getPatientName = (r) =>
  r.patient || r.customer?.name || r.notes?.patientName || r.description || "—";

/* ---------- Main component ---------- */
export default function PaymentLinks({ refreshSignal }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  // toolbar filters
  const [paidOnly, setPaidOnly] = useState(false);
  const [daysActive, setDaysActive] = useState(false);
  const [daysWindow, setDaysWindow] = useState(30);
  const [showDaysMenu, setShowDaysMenu] = useState(false);
  const [showExport, setShowExport] = useState(false);

  // export range defaults
  const [exportFrom, setExportFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  });
  const [exportTo, setExportTo] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  });

  // pagination
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);

  // popover outside-click handling
  const daysRef = useRef(null);
  const exportRef = useRef(null);
  useEffect(() => {
    const onDocClick = (e) => {
      if (
        showDaysMenu &&
        daysRef.current &&
        !daysRef.current.contains(e.target)
      )
        setShowDaysMenu(false);
      if (
        showExport &&
        exportRef.current &&
        !exportRef.current.contains(e.target)
      )
        setShowExport(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [showDaysMenu, showExport]);

  const base =
    (import.meta.env.VITE_API_BASE_URL &&
      import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")) ||
    "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net";

  const fetchLinks = useCallback(async () => {
    try {
      setErr("");
      setLoading(true);
      const res = await fetch(
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getPaymentLinks`
      );
      const data = await res.json();
      if (!res.ok || !data?.ok)
        throw new Error(data?.error || "Failed to load payment links");
      const items = data.items || [];
      setRows(items);
      // clamp selection to available items
      if (!selectedId && items[0]) setSelectedId(items[0].id);
      if (selectedId && !items.some((i) => i.id === selectedId) && items[0]) {
        setSelectedId(items[0].id);
      }
    } catch (e) {
      setErr(e.message || "Error loading payment links");
    } finally {
      setLoading(false);
    }
  }, [base, selectedId]);

  useEffect(() => {
    fetchLinks();
    // short auto-refresh
    const start = Date.now();
    const id = setInterval(() => {
      if (Date.now() - start > 2 * 60 * 1000) return clearInterval(id);
      fetchLinks();
    }, 15000);
    const onFocus = () => fetchLinks();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchLinks]);

  // parent refresh
  useEffect(() => {
    if (refreshSignal) fetchLinks();
  }, [refreshSignal, fetchLinks]);

  /* --- filtering --- */
  const filtered = useMemo(() => {
    let list = rows;
    if (paidOnly) list = list.filter((r) => isPaidStatus(r.status));
    if (daysActive) list = list.filter((r) => isWithinDays(r, daysWindow));
    return list;
  }, [rows, paidOnly, daysActive, daysWindow]);

  // reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [paidOnly, daysActive, daysWindow]);

  // pagination math
  const totalCount = filtered.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  useEffect(() => {
    if (page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);

  const startIdx = (safePage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, totalCount);
  const pageRows = filtered.slice(startIdx, endIdx);

  // keep selection on current page (or first available)
  useEffect(() => {
    if (loading) return;
    const onPage = pageRows.some((r) => r.id === selectedId);
    const stillExists = filtered.some((r) => r.id === selectedId);
    if (!stillExists || (!onPage && pageRows.length)) {
      setSelectedId(pageRows[0]?.id ?? filtered[0]?.id ?? null);
    }
  }, [pageRows, filtered, selectedId, loading]);

  const selected = useMemo(
    () => rows.find((r) => r.id === selectedId),
    [rows, selectedId]
  );

  /* ---- CSV export (Excel-safe) ---- */
  const asExcelText = (val) =>
    val === null || val === undefined || val === "" ? "" : `="${String(val)}"`;

  const exportCSV = () => {
    const sel = rows.filter((r) => inRange(r, exportFrom, exportTo));
    const head = [
      "Link ID",
      "Patient",
      "Created",
      "Amount",
      "Status",
      "Short URL",
      "Payment ID",
    ];
    const lines = sel.map((r) => [
      r.id || "",
      getPatientName(r),
      asExcelText(ymdFromMs(createdMs(r))), // Excel-safe date (prevents #######)
      Number(r.amount ?? 0),
      r.status || "",
      r.short_url || "",
      r.payment_id || "",
    ]);

    const csv = [head, ...lines]
      .map((row) =>
        row
          .map((cell) => {
            if (cell === null || cell === undefined) return "";
            const s = String(cell);
            if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
            return s;
          })
          .join(",")
      )
      .join("\n");

    // Prepend BOM so Excel opens UTF-8 correctly (₹, names, etc.)
    const csvWithBOM = "\uFEFF" + csv;

    const blob = new Blob([csvWithBOM], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payment_links_${exportFrom}_to_${exportTo}.csv`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      {/* Toolbar */}
      <div className="px-3 sm:px-4 py-3 flex flex-wrap items-center gap-2 border-b relative">
        <Chip
          active={paidOnly}
          icon={Filter}
          onClick={() => setPaidOnly((v) => !v)}
        >
          Paid
        </Chip>

        {/* Last X days */}
        <div className="relative" ref={daysRef}>
          <Chip
            active={daysActive}
            icon={CalendarDays}
            onClick={() => setShowDaysMenu((s) => !s)}
          >
            {daysActive ? `Last ${daysWindow} days` : "Last 30 days"}
          </Chip>
          {showDaysMenu && (
            <div className="absolute z-20 mt-2 w-44 rounded-lg border border-gray-200 bg-white shadow-lg p-1">
              {[7, 10, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm hover:bg-gray-50 ${
                    daysActive && daysWindow === d ? "bg-gray-100" : ""
                  }`}
                  onClick={() => {
                    setDaysActive(true);
                    setDaysWindow(d);
                    setShowDaysMenu(false);
                  }}
                >
                  <span>Last {d} days</span>
                  {daysActive && daysWindow === d ? <Check size={14} /> : null}
                </button>
              ))}
              <div className="h-px bg-gray-100 my-1" />
              <button
                type="button"
                className="w-full px-3 py-2 rounded-md text-sm text-gray-600 hover:bg-gray-50"
                onClick={() => {
                  setDaysActive(false);
                  setShowDaysMenu(false);
                }}
              >
                Clear filter
              </button>
            </div>
          )}
        </div>

        {/* Export CSV */}
        <div className="relative" ref={exportRef}>
          <Chip
            active={showExport}
            icon={Download}
            onClick={() => setShowExport((s) => !s)}
          >
            Export CSV
          </Chip>
          {showExport && (
            <div className="absolute z-20 mt-2 w-[260px] rounded-xl border border-gray-200 bg-white shadow-lg p-3">
              <div className="text-xs text-gray-500 mb-2">Choose range</div>
              <div className="space-y-2">
                <div>
                  <div className="text-[11px] text-gray-500 mb-1">From</div>
                  <input
                    type="date"
                    value={exportFrom}
                    onChange={(e) => setExportFrom(e.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 px-2 text-sm"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-gray-500 mb-1">To</div>
                  <input
                    type="date"
                    value={exportTo}
                    onChange={(e) => setExportTo(e.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 px-2 text-sm"
                  />
                </div>
                <div className="pt-1 flex items-center justify-between">
                  <button
                    className="h-9 px-3 rounded-md border text-sm hover:bg-gray-50"
                    onClick={() => setShowExport(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="h-9 px-3 rounded-md bg-black text-white text-sm"
                    onClick={() => {
                      exportCSV();
                      setShowExport(false);
                    }}
                  >
                    Export
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={fetchLinks}
            className="inline-flex items-center gap-1 rounded-md border px-3 h-9 text-sm hover:bg-gray-50"
            title="Refresh"
          >
            <RefreshCcw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 sm:gap-6 p-3 sm:p-4">
        {/* LEFT: list */}
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-3 sm:px-4 py-3 text-[12px] text-gray-500 border-b">
            {loading
              ? "Loading…"
              : totalCount > 0
              ? `Showing ${startIdx + 1}–${endIdx} of ${totalCount} links`
              : "No links"}
            {err ? <span className="text-rose-600 ml-2">• {err}</span> : null}
          </div>

          {/* Header row (desktop only) */}
          <div className="hidden md:grid grid-cols-4 px-4 py-2 text-[12px] text-gray-500 bg-gray-50 border-b">
            <div className="text-left">Link ID</div>
            <div className="text-left">Patient</div>
            <div className="text-left">Created</div>
            <div className="text-left">Amount</div>
          </div>

          <ul className="divide-y" aria-busy={loading}>
            {/* Spinner row */}
            {loading ? (
              <li className="py-12">
                <div className="flex items-center justify-center">
                  <Spinner size={28} />
                </div>
              </li>
            ) : null}

            {!loading && pageRows.length === 0 ? (
              <li className="px-4 py-6 text-sm text-gray-500">
                No payment links found.
              </li>
            ) : null}

            {!loading &&
              pageRows.map((r) => (
                <li key={r.id}>
                  {/* DESKTOP ROW */}
                  <div
                    onClick={() => setSelectedId(r.id)}
                    className={`hidden md:grid grid-cols-4 items-center px-4 py-3 text-sm cursor-pointer ${
                      selectedId === r.id
                        ? "bg-gray-50"
                        : "bg-white hover:bg-gray-50/60"
                    }`}
                  >
                    <div className="truncate text-gray-800">{r.id}</div>
                    <div className="truncate text-gray-800">
                      {getPatientName(r)}
                    </div>
                    <div className="text-gray-700 whitespace-nowrap">
                      {fmtDate(createdMs(r))}
                    </div>
                    <div className="text-gray-800 whitespace-nowrap">
                      {formatINR(r.amount)}
                    </div>
                  </div>

                  {/* MOBILE CARD */}
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className="md:hidden w-full text-left px-3 py-3 hover:bg-gray-50"
                    aria-selected={selectedId === r.id}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-gray-900">
                        {getPatientName(r)}
                      </div>
                      {/* Removed Status badge */}
                    </div>
                    <div className="mt-1 text-[12px] text-gray-500">{r.id}</div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                      <div className="text-gray-600">
                        <span className="text-gray-500">Created: </span>
                        {fmtDate(createdMs(r))}
                      </div>
                      <div className="text-right font-semibold text-gray-900">
                        {formatINR(r.amount)}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
          </ul>

          {/* Pagination footer */}
          <div className="px-3 sm:px-4 py-2 flex items-center justify-end gap-2 text-xs text-gray-500 border-t">
            <button
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              <ChevronLeft size={14} />
              Prev
            </button>
            <span className="inline-flex items-center justify-center min-w-[2rem] h-7 rounded border border-gray-200 bg-white">
              {safePage} / {pageCount}
            </span>
            <button
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              disabled={safePage >= pageCount}
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* RIGHT: details */}
        <aside className="rounded-xl border border-gray-200">
          <header className="px-4 py-3 border-b">
            <h3 className="text-sm font-semibold">Payment Link Details</h3>
          </header>

          {!selected ? (
            <div className="p-6 text-sm text-gray-500">
              Select a payment link
            </div>
          ) : (
            <div className="p-4 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Meta label="Link ID" value={selected.id} />
                <Meta label="Created" value={fmtDate(createdMs(selected))} />
                <Meta label="Patient" value={selected.patient || "—"} />
                <Meta label="Amount" value={formatINR(selected.amount)} />
                {/* Removed Status meta */}
                <Meta label="Phone" value={selected.phone || "—"} />
                <Meta label="Email" value={selected.email || "—"} />
                <Meta
                  label="Short URL"
                  value={
                    selected.short_url ? (
                      <a
                        href={selected.short_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline"
                      >
                        Open <ExternalLink size={14} />
                      </a>
                    ) : (
                      "—"
                    )
                  }
                />
                <Meta label="Payment ID" value={selected.payment_id || "—"} />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
                  onClick={() =>
                    selected.short_url &&
                    window.open(selected.short_url, "_blank")
                  }
                  disabled={!selected.short_url}
                >
                  <ExternalLink size={16} /> Open Link
                </button>
                <button
                  className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
                  onClick={fetchLinks}
                >
                  <RefreshCcw size={16} /> Refresh
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
