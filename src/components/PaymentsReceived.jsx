// src/components/PaymentsReceived.jsx
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Download,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Check,
} from "lucide-react";
import Spinner from "./Spinner";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// 🔹 Firestore (to read Settings → Clinic)
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";

/* -------------------------- tiny UI helpers -------------------------- */
function ChipButton({ active, children, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm transition-colors ${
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
function Badge({ children, tone = "default" }) {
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

/* -------------------------- date helpers -------------------------- */
const parseYMD = (str) => {
  if (typeof str === "string" && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.split("-").map((n) => Number(n));
    return new Date(y, m - 1, d);
  }
  const t = new Date(str);
  return isNaN(t.getTime()) ? null : t;
};
const isWithinDays = (dateStr, days) => {
  const d = parseYMD(dateStr);
  if (!d) return false;
  const now = new Date();
  const diff = (now - d) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= days;
};
const inRange = (dateStr, from, to) => {
  const d = parseYMD(dateStr);
  const f = from ? parseYMD(from) : null;
  const t = to ? parseYMD(to) : null;
  if (!d) return false;
  if (f && d < f) return false;
  if (t && d > t) return false;
  return true;
};

/* -------------------------- API helpers -------------------------- */
const BASE =
  (import.meta.env.VITE_API_BASE_URL &&
    import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")) ||
  "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net";

/** Detect non-JSON (e.g., 404 HTML) and raise a readable error */
async function getJSON(url, init) {
  const res = await fetch(url, init);
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const txt = await res.text();
  if (!ct.includes("application/json")) {
    const path = (() => {
      try {
        return new URL(url).pathname;
      } catch {
        return url;
      }
    })();
    throw new Error(`${res.status} ${res.statusText} at ${path}`);
  }
  const json = JSON.parse(txt);
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json;
}

/* -------------------------- Clinic settings + header -------------------------- */
const safePick = (obj, keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return "";
};

const readLocalClinic = () => {
  // support a few historic keys in localStorage if you had them
  const candidates = [
    "settings.clinic",
    "clinic_settings",
    "clinicInfo",
    "clinic.info",
  ];
  let merged = {};
  for (const k of candidates) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) merged = { ...merged, ...(JSON.parse(raw) || {}) };
    } catch {}
  }
  return normalizeClinic(merged);
};

const normalizeClinic = (raw) => ({
  name: safePick(raw, ["clinicName", "name"]) || "Clinic",
  phone: safePick(raw, ["phone", "phoneNumber"]),
  email: safePick(raw, ["email", "emailAddress"]),
  address: safePick(raw, ["address"]),
  reg: safePick(raw, ["registrationNumber", "reg"]),
  gst: safePick(raw, ["gstNumber", "gst"]),
  // We store base64 at settings/clinic.logoData (from your SettingsClinic.jsx)
  logoDataURL: safePick(raw, ["logoData", "logoDataURL", "logoBase64"]) || "",
});

async function readFirestoreClinic() {
  let data = {};
  // Primary: the Settings page you pasted writes here
  try {
    const snap = await getDoc(doc(db, "settings", "clinic"));
    if (snap.exists()) data = { ...data, ...(snap.data() || {}) };
  } catch {}
  // Fallback: older location some projects use
  try {
    const snap = await getDoc(doc(db, "meta", "clinic"));
    if (snap.exists()) data = { ...data, ...(snap.data() || {}) };
  } catch {}

  return normalizeClinic(data);
}

const mergeClinic = (fs, ls) => ({
  name: fs.name || ls.name || "Clinic",
  phone: fs.phone || ls.phone || "",
  email: fs.email || ls.email || "",
  address: fs.address || ls.address || "",
  reg: fs.reg || ls.reg || "",
  gst: fs.gst || ls.gst || "",
  logoDataURL: fs.logoDataURL || ls.logoDataURL || "",
});

/** Draws the same clinic block (logo + full details) used on invoices */
const renderClinicHeader = (doc, clinic, margin = 48, startY = 48) => {
  const pageW = doc.internal.pageSize.getWidth();
  let x = margin;
  let y = startY;

  if (clinic.logoDataURL) {
    try {
      const fmt = clinic.logoDataURL.startsWith("data:image/png")
        ? "PNG"
        : "JPEG";
      const dim = 48;
      doc.addImage(clinic.logoDataURL, fmt, x, y - 6, dim, dim);
      x += dim + 12;
    } catch {}
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(clinic.name || "Clinic", x, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  if (clinic.address) {
    const lines = doc.splitTextToSize(
      String(clinic.address),
      pageW - x - margin
    );
    doc.text(lines, x, y);
    y += lines.length * 12;
  }

  const l2 = [clinic.phone, clinic.email].filter(Boolean).join("  •  ");
  if (l2) {
    doc.text(l2, x, y);
    y += 12;
  }

  const l3 = [
    clinic.reg && `Reg: ${clinic.reg}`,
    clinic.gst && `GST: ${clinic.gst}`,
  ]
    .filter(Boolean)
    .join("  •  ");
  if (l3) {
    doc.text(l3, x, y);
    y += 12;
  }

  return Math.max(y, startY + 48) + 8;
};

/* -------------------------- component -------------------------- */
export default function PaymentsReceived() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [err, setErr] = useState("");

  // 🧩 clinic state (loaded once and reused for PDF header)
  const [clinic, setClinic] = useState({
    name: "Clinic",
    phone: "",
    email: "",
    address: "",
    reg: "",
    gst: "",
    logoDataURL: "",
  });

  useEffect(() => {
    (async () => {
      const fs = await readFirestoreClinic();
      const ls = readLocalClinic();
      setClinic(mergeClinic(fs, ls));
    })();
  }, []);

  // Filter: Last X days
  const [daysActive, setDaysActive] = useState(false);
  const [daysWindow, setDaysWindow] = useState(30);
  const [showDaysMenu, setShowDaysMenu] = useState(false);

  // Export popover
  const [showExport, setShowExport] = useState(false);
  const [exportFrom, setExportFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [exportTo, setExportTo] = useState(() => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  // Pagination (client-side)
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);

  // close popovers on outside click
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

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      // Try a few endpoint names for compatibility
      const endpoints = [
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getReceivedPayments`,
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getAllPayments`, // Try this for debugging
      ];
      let data = null;
      const errors = [];
      for (const url of endpoints) {
        try {
          data = await getJSON(url);
          break;
        } catch (e) {
          errors.push(String(e?.message || e));
        }
      }
      if (!data) {
        setRows([]);
        setErr(errors[errors.length - 1] || "Unable to load payments");
        return;
      }
      const items = Array.isArray(data.items) ? data.items : [];

      // 🔹 FIX THE DATA MAPPING HERE
      const mappedItems = items.map((item) => ({
        id: item.id,
        patient: item.patient || "Unknown",
        date: item.createdAt
          ? new Date(item.createdAt).toISOString().split("T")[0] // Convert to YYYY-MM-DD
          : new Date().toISOString().split("T")[0], // fallback to today
        amount: item.amount || 0,
        method: item.method || "unknown",
        appliedTo: item.notes?.invoiceId || item.notes?.patientName || "-", // Map from notes
        status: item.status || "pending",
        // Keep original fields for debugging
        rawCreatedAt: item.createdAt,
        rawNotes: item.notes,
      }));

      mappedItems.sort((a, b) =>
        b.date > a.date ? 1 : b.date < a.date ? -1 : 0
      );
      setRows(mappedItems);
      if (!selectedId && mappedItems.length) setSelectedId(mappedItems[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  const syncNow = useCallback(async () => {
    try {
      setSyncing(true);
      await fetch(
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/syncRazorpayPayments`,
        { method: "POST" }
      );
      await load();
    } finally {
      setSyncing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  const selected = rows.find((r) => r.id === selectedId) || null;

  /* ------------------ filtered rows ------------------ */
  const filtered = useMemo(() => {
    let list = rows;
    if (daysActive) list = list.filter((r) => isWithinDays(r.date, daysWindow));
    return list;
  }, [rows, daysActive, daysWindow]);

  // Reset page when filter changes
  useEffect(() => setPage(1), [daysActive, daysWindow]);

  // Pagination math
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

  // Keep selection on-page when list/page changes
  useEffect(() => {
    if (loading) return;
    const onPage = pageRows.some((r) => r.id === selectedId);
    const stillExists = filtered.some((r) => r.id === selectedId);
    if (!stillExists || (!onPage && pageRows.length)) {
      setSelectedId(pageRows[0]?.id ?? filtered[0]?.id ?? null);
    }
  }, [pageRows, filtered, selectedId, loading]);

  /* ------------------ CSV export ------------------ */
  const asExcelText = (val) =>
    val === null || val === undefined || val === "" ? "" : `="${String(val)}"`;

  const exportCSV = () => {
    const sel = rows.filter((r) => inRange(r.date, exportFrom, exportTo));
    const head = [
      "Payment ID",
      "Patient",
      "Date",
      "Amount",
      "Method",
      "Applied To",
      "Status",
    ];
    const lines = sel.map((r) => [
      r.id || "",
      r.patient || "",
      asExcelText(r.date || ""),
      Number(r.amount ?? 0),
      r.method || "",
      r.appliedTo || "",
      r.status || "",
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

    const csvWithBOM = "\uFEFF" + csv;
    const blob = new Blob([csvWithBOM], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments_${exportFrom}_to_${exportTo}.csv`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  /* ------------------ PDF receipt (with clinic header + logo) ------------------ */
  const money = (n) => `Rs ${Number(n ?? 0).toLocaleString("en-IN")}`;

  const downloadReceipt = (pmt) => {
    if (!pmt) return;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 48;

    // 🔻 draw clinic name + address + contacts + Reg/GST AND the logo
    let y = renderClinicHeader(doc, clinic, margin, margin);

    // Title
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Payment Receipt", margin, y);
    y += 12;

    // Table
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "helvetica", fontSize: 10, cellPadding: 6 },
      head: [["Field", "Value"]],
      body: [
        ["Payment ID", pmt.id || "-"],
        ["Date", pmt.date || "-"],
        ["Patient", pmt.patient || "-"],
        ["Method", pmt.method || "-"],
        ["Applied To", pmt.appliedTo || "-"],
        ["Status", (pmt.status || "").toString().toLowerCase() || "-"],
        ["Amount", money(pmt.amount)],
      ],
      columnStyles: { 1: { cellWidth: "auto" } },
    });
    y = doc.lastAutoTable.finalY + 12;

    // Footer
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(
      `Generated on ${new Date().toISOString().slice(0, 10)}`,
      margin,
      y
    );

    const filename = `payment_receipt_${(pmt.id || "receipt")
      .replace(/[^\w.-]/g, "_")
      .slice(0, 80)}.pdf`;
    doc.save(filename);
  };

  return (
    <Tooltip.TooltipProvider>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 sm:gap-6">
        {/* LEFT: list card */}
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="px-3 sm:px-4 py-3 flex flex-wrap items-center gap-2 border-b relative">
            <div className="relative" ref={daysRef}>
              <ChipButton
                active={daysActive}
                icon={CalendarDays}
                onClick={() => setShowDaysMenu((s) => !s)}
              >
                {daysActive ? `Last ${daysWindow} days` : "Last 30 days"}
              </ChipButton>
              {showDaysMenu && (
                <div className="absolute z-20 mt-2 w-40 rounded-lg border border-gray-200 bg-white shadow-lg p-1">
                  {[7, 10, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm hover:bg-gray-50 ${
                        daysWindow === d && daysActive ? "bg-gray-100" : ""
                      }`}
                      onClick={() => {
                        setDaysActive(true);
                        setDaysWindow(d);
                        setShowDaysMenu(false);
                      }}
                    >
                      <span>Last {d} days</span>
                      {daysWindow === d && daysActive ? (
                        <Check size={14} />
                      ) : null}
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
              <ChipButton
                active={showExport}
                icon={Download}
                onClick={() => setShowExport((s) => !s)}
              >
                Export CSV
              </ChipButton>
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
                        type="button"
                        className="h-9 px-3 rounded-md border text-sm hover:bg-gray-50"
                        onClick={() => setShowExport(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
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

            <ChipButton icon={RefreshCw} onClick={syncNow}>
              {syncing ? "Syncing…" : "Sync Now"}
            </ChipButton>

            <div className="ml-auto text-xs text-gray-500">
              {totalCount > 0
                ? `Showing ${startIdx + 1}–${endIdx} of ${totalCount} payments`
                : loading
                ? "Loading…"
                : err
                ? err
                : "No payments"}
            </div>
          </div>

          {/* Header (desktop) */}
          <div className="hidden md:grid grid-cols-7 gap-x-6 px-8 py-3 text-sm font-medium text-gray-700 border-b bg-gray-50 rounded-t-xl">
            <div className="truncate">Payment ID</div>
            <div>Patient</div>
            <div className="text-center">Date</div>
            <div className="text-right">Amount</div>
            <div>Method</div>
            <div className="truncate">Applied to</div>
          </div>

          {/* Body */}
          <ul className="divide-y" aria-busy={loading}>
            {loading ? (
              <li className="py-10">
                <div className="flex items-center justify-center">
                  <Spinner size={28} />
                </div>
              </li>
            ) : null}

            {!loading && pageRows.length === 0 ? (
              <li className="px-4 py-8 text-sm text-gray-500">
                No payments found.
              </li>
            ) : null}

            {!loading &&
              pageRows.map((r, idx) => (
                <li key={r.id}>
                  {/* Desktop row */}
                  <div
                    onClick={() => setSelectedId(r.id)}
                    className={`hidden md:grid grid-cols-7 gap-x-6 items-center px-8 py-3 text-sm cursor-pointer transition ${
                      selectedId === r.id
                        ? "bg-blue-50"
                        : idx % 2 === 0
                        ? "bg-white"
                        : "bg-gray-50"
                    } hover:bg-blue-100`}
                    style={{ borderBottom: "1px solid #f1f1f1" }}
                  >
                    <div className="truncate text-gray-800">{r.id}</div>
                    <div className="text-gray-800">{r.patient || "-"}</div>
                    <div className="text-right text-gray-700">{r.date}</div>
                    <div className="text-right text-gray-900">
                      ₹{Number(r.amount ?? 0).toLocaleString()}
                    </div>
                    <div className="text-gray-700">{r.method || "-"}</div>
                    <div className="truncate text-gray-700">
                      {r.appliedTo || "-"}
                    </div>
                  </div>

                  {/* Mobile card */}
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className="md:hidden w-full text-left px-3 py-3 hover:bg-gray-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-gray-900">
                        {r.patient}
                      </div>
                      {(r.status || "").toLowerCase() === "success" ? (
                        <Badge tone="success">success</Badge>
                      ) : (r.status || "").toLowerCase() === "refunded" ? (
                        <Badge tone="warning">refunded</Badge>
                      ) : (
                        <Badge>pending</Badge>
                      )}
                    </div>
                    <div className="mt-1 text-[12px] text-gray-500">{r.id}</div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                      <div className="text-gray-600">
                        <span className="text-gray-500">Date: </span>
                        {r.date}
                      </div>
                      <div className="text-right font-semibold text-gray-900">
                        ₹{Number(r.amount ?? 0).toLocaleString()}
                      </div>
                      <div className="text-gray-600">
                        <span className="text-gray-500">Method: </span>
                        {r.method}
                      </div>
                      <div className="text-gray-600">
                        <span className="text-gray-500">Applied: </span>
                        {r.appliedTo}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
          </ul>

          {/* Footer / pagination */}
          <div className="px-3 sm:px-4 py-2 flex items-center justify-end gap-2 text-xs text-gray-500 border-t">
            <button
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="inline-flex items-center justify-center min-w-[2rem] h-7 rounded border border-gray-200 bg-white">
              {safePage} / {pageCount}
            </span>
            <button
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              disabled={safePage >= pageCount}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* RIGHT: details */}
        <aside className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <header className="px-5 py-3 border-b">
            <h3 className="text-sm font-semibold">Payment Details</h3>
          </header>

          {!selected ? (
            <div className="p-6 text-sm text-gray-500">Select a payment</div>
          ) : (
            <div className="p-4 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Meta label="Payment ID" value={selected.id} />
                <Meta label="Patient" value={selected.patient} />
                <Meta
                  label="Amount"
                  value={`₹${Number(selected.amount ?? 0).toLocaleString()}`}
                />
                <Meta label="Method" value={selected.method} />
                <Meta label="Date" value={selected.date} />
                <Meta label="Applied to" value={selected.appliedTo} />
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                  onClick={() => downloadReceipt(selected)}
                >
                  <Download size={16} />
                  Download Receipt
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </Tooltip.TooltipProvider>
  );
}
