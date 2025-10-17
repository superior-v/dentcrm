// src/pages/PaymentPage.jsx
import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  Send,
  CreditCard,
  Menu,
  X,
  RefreshCw,
} from "lucide-react";

import Sidebar from "../components/Sidebar";
import PaymentsReceived from "../components/PaymentsReceived";
import PaymentLinks from "../components/PaymentLinks";
import RecordPaymentModal from "../components/RecordPaymentModal";
import SendPaymentLinkModal from "../components/SendPaymentLinkModal";
import Spinner from "../components/Spinner";

// Firestore / Storage
import { db, storage } from "../firebase";
import {
  collectionGroup,
  onSnapshot,
  doc,
  getDoc,
  updateDoc,
  arrayUnion,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef } from "firebase/storage";

// PDF
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/* ---------- small UI helpers ---------- */

function StatCard({ label, value, sub, icon, tone = "default" }) {
  const toneMap =
    tone === "green"
      ? { bg: "bg-green-50", fg: "text-green-700", iconBg: "bg-green-100" }
      : tone === "red"
      ? { bg: "bg-rose-50", fg: "text-rose-700", iconBg: "bg-rose-100" }
      : { bg: "bg-gray-50", fg: "text-gray-700", iconBg: "bg-gray-100" };
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 hover:shadow-sm">
      <div className="flex items-center gap-3">
        <div
          className={`h-9 w-9 rounded-lg grid place-items-center ${toneMap.iconBg}`}
        >
          {icon}
        </div>
        <div className="flex-1">
          <div className="text-[11px] text-gray-500">{label}</div>
          <div className="text-xl font-semibold">{value}</div>
          {sub ? (
            <div className={`text-[11px] ${toneMap.fg} mt-0.5`}>{sub}</div>
          ) : null}
        </div>
      </div>
    </div>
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

function ChipButton({
  active,
  children,
  icon: Icon,
  onClick,
  disabled = false,
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      disabled={disabled}
      className={`inline-flex items-center gap-2 rounded-md border px-3 h-9 text-sm transition-colors disabled:opacity-50 ${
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

function Meta({ label, value }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-gray-500">{label}</div>
      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
        {typeof value === "string" || typeof value === "number" ? (
          <span className="text-gray-800 text-sm">{value}</span>
        ) : (
          value
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
        {title}
      </div>
      <div>{children}</div>
    </div>
  );
}

function ListRow({ label, value, valueDisplay, shaded, strong }) {
  return (
    <div
      className={`flex items-center justify-between px-3 py-1.5 border-b last:border-b-0 ${
        shaded ? "bg-gray-50" : ""
      }`}
    >
      <span className="text-gray-700">{label}</span>
      {valueDisplay ? (
        <span>{valueDisplay}</span>
      ) : (
        <span className={strong ? "font-medium" : ""}>{value}</span>
      )}
    </div>
  );
}

/* ---------- numeric helpers ---------- */
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const parsed = parseFloat(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

/* ---------- invoice math ---------- */
const subTotal = (items) =>
  (items || []).reduce((s, it) => s + num(it?.amount), 0);
const paidTotal = (payments) =>
  (payments || []).reduce((s, p) => s + num(p?.amount), 0);
const computeTotals = (items, tax = 0, discount = 0) =>
  subTotal(items) + num(tax) - num(discount);
const statusFrom = (total, paid) =>
  paid >= total ? "paid" : paid > 0 ? "partial" : "overdue";

/* ---------- CSV helpers ---------- */
const csvEscape = (val) => {
  if (val === null || val === undefined) return "";
  const s = String(val);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toYMD = (d) => {
  if (!d) return "";
  const t = new Date(d);
  if (Number.isNaN(t.getTime())) return String(d);
  const pad = (n) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
};
const excelSafeDate = (d) => (d ? `'${toYMD(d)}` : "");

/* ---------- Clinic Settings: loaders + merge ---------- */

// read helpers
const pick = (obj, keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return "";
};
const readJSON = (keys) => {
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) return JSON.parse(raw);
    } catch {}
  }
  return null;
};
const readString = (keys) => {
  for (const k of keys) {
    const v = localStorage.getItem(k);
    if (v) return v;
  }
  return null;
};

// LocalStorage: in case you cache or prefill settings there
const loadClinicFromLocalStorage = () => {
  const blocks = [
    readJSON([
      "settings.clinic",
      "clinic_settings",
      "clinicInfo",
      "clinic.info",
    ]),
  ].filter(Boolean);
  const merged = Object.assign({}, ...blocks);

  return {
    name: pick(merged, ["name", "clinicName", "Clinic Name"]),
    phone: pick(merged, ["phone", "phoneNumber", "Phone Number"]),
    email: pick(merged, ["email", "emailAddress", "Email Address"]),
    address: pick(merged, ["address", "Address"]),
    reg: pick(merged, ["registrationNumber", "reg", "Registration Number"]),
    gst: pick(merged, ["gst", "gstNumber", "GST Number"]),
    // prefer in-memory base64 if present
    logoDataURL:
      readString([
        "clinicLogoDataURL",
        "clinic.logoDataURL",
        "settings.clinic.logoDataURL",
      ]) ||
      merged.logoData ||
      "",
    logoURL: readString(["clinicLogoURL", "settings.clinic.logoURL"]) || "",
  };
};

// Optional network helpers for URL/path fallback
const toDataURL = async (url) => {
  const res = await fetch(url);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Try several possible doc locations (we will include your Settings path)
const POSSIBLE_CLINIC_DOCS = [
  ["settings", "clinic"], // <- your SettingsClinic.jsx saves here
  ["meta", "clinic"],
  ["config", "clinic"],
  ["configs", "clinic"],
  ["clinic", "settings"],
  ["admin", "clinic"],
  ["app", "clinic"],
];

async function loadClinicFromFirestore() {
  let found = {};
  try {
    const docs = await Promise.all(
      POSSIBLE_CLINIC_DOCS.map(([a, b]) =>
        getDoc(doc(db, a, b)).catch(() => ({ exists: () => false }))
      )
    );
    for (const snap of docs) {
      if (snap?.exists?.()) {
        found = { ...found, ...(snap.data() || {}) };
      }
    }
  } catch (e) {
    console.warn("Clinic settings fetch failed:", e);
  }

  const clinic = {
    name: pick(found, ["name", "clinicName"]),
    phone: pick(found, ["phone", "phoneNumber"]),
    email: pick(found, ["email", "emailAddress"]),
    address: pick(found, ["address"]),
    reg: pick(found, ["registrationNumber", "reg"]),
    gst: pick(found, ["gst", "gstNumber"]),
    // accept base64 under any of these keys (your SettingsClinic uses logoData)
    logoDataURL: pick(found, ["logoDataURL", "logoBase64", "logoData"]),
    logoURL: pick(found, ["logoURL", "logoUrl"]),
    logoPath: pick(found, [
      "logoPath",
      "logoFilePath",
      "logoStoragePath",
      "logoGsPath",
    ]),
  };

  // If only URL or Storage path is present, try to materialize it
  try {
    if (!clinic.logoDataURL) {
      if (clinic.logoURL) {
        clinic.logoDataURL = await toDataURL(clinic.logoURL);
      } else if (clinic.logoPath && storage) {
        const url = await getDownloadURL(storageRef(storage, clinic.logoPath));
        clinic.logoDataURL = await toDataURL(url);
      }
    }
  } catch (e) {
    console.warn("Clinic logo load failed:", e);
  }

  return clinic;
}

const mergeClinic = (a, b) => ({
  name: a.name || b.name || "Clinic",
  phone: a.phone || b.phone || "",
  email: a.email || b.email || "",
  address: a.address || b.address || "",
  reg: a.reg || b.reg || "",
  gst: a.gst || b.gst || "",
  // allow both logoDataURL and logoData
  logoDataURL: a.logoDataURL || a.logoData || b.logoDataURL || b.logoData || "",
});

/* ---------- draw clinic header ---------- */
const renderClinicHeader = (doc, clinic, margin = 48, startY = 48) => {
  const pageW = doc.internal.pageSize.getWidth();
  let x = margin;
  let y = startY;

  const img = clinic.logoDataURL || clinic.logoData; // prefer base64 from settings
  if (img) {
    try {
      const fmt = img.startsWith("data:image/png") ? "PNG" : "JPEG";
      const dim = 48;
      doc.addImage(img, fmt, x, y - 6, dim, dim);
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

/* ---------- API helpers ---------- */
const syncRazorpayPayments = async () => {
  try {
    const response = await fetch(
      "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/syncRazorpayPayments",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ days: 30 }),
      }
    );

    const data = await response.json();
    if (data.ok) {
      console.log(
        `Synced ${data.count} payments, updated ${data.invoiceUpdates} invoices`
      );
      return data;
    } else {
      throw new Error(data.error || "Sync failed");
    }
  } catch (error) {
    console.error("Payment sync error:", error);
    throw error;
  }
};

/* ---------- PAGE ---------- */

export default function PaymentPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [tab, setTab] = useState("invoices");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [showPaidOnly, setShowPaidOnly] = useState(false);
  const [daysFilter, setDaysFilter] = useState(null);
  const [showDaysMenu, setShowDaysMenu] = useState(false);

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  // clinic settings (merged & cached in state)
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
      const fs = await loadClinicFromFirestore();
      const ls = loadClinicFromLocalStorage();
      setClinic(mergeClinic(fs, ls));
    })();
  }, []);

  // pagination (single declaration!)
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);

  const isWithinLastNDays = (dateStr, days) => {
    if (!dateStr) return false;
    const date = new Date(dateStr);
    const now = new Date();
    const diff = (now - date) / (1000 * 60 * 60 * 24);
    return diff <= days && diff >= 0;
  };

  // Manual sync function
  const handleSyncPayments = async () => {
    setSyncing(true);
    try {
      await syncRazorpayPayments();
      // The real-time listener will automatically update the invoices
    } catch (error) {
      alert("Payment sync failed: " + error.message);
    } finally {
      setSyncing(false);
    }
  };

  // Realtime subscription: all patients' visits
  useEffect(() => {
    let first = true;
    const unsub = onSnapshot(collectionGroup(db, "visits"), async (qs) => {
      try {
        if (first) setLoading(true);
        const raw = qs.docs.map((d) => {
          const data = d.data();
          const patientRef = d.ref.parent?.parent;
          const patientId = patientRef?.id || data.patientId || "";
          return { visitId: d.id, patientId, ...data };
        });

        // join patients
        const uniquePatientIds = Array.from(
          new Set(raw.map((r) => r.patientId).filter(Boolean))
        );
        const patientMap = new Map();
        await Promise.all(
          uniquePatientIds.map(async (pid) => {
            try {
              const snap = await getDoc(doc(db, "patients", pid));
              if (snap.exists()) patientMap.set(pid, snap.data());
            } catch {}
          })
        );

        // normalize
        const normalized = raw.map((v) => {
          const patientDoc = patientMap.get(v.patientId) || {};
          const items = Array.isArray(v.items)
            ? v.items.map((it) => ({ ...it, amount: num(it?.amount) }))
            : [];
          const tax = num(v.tax);
          const discount = num(v.discount);
          const total = computeTotals(items, tax, discount);
          const payments = (v.payments || []).map((p) => ({
            method: p.method || p.mode || "—",
            ref: p.ref || p.id || "",
            date: p.date || v.date || "",
            amount: num(p.amount),
            source: p.source || "manual", // Track payment source
            razorpayId: p.razorpayId || null,
          }));
          const paid = paidTotal(payments);
          const status = statusFrom(total, paid);

          const invoiceId =
            v.invoiceNo ||
            `INV-${(v.visitId || "").toString().slice(0, 4).toUpperCase()}${(
              v.visitId || ""
            )
              .toString()
              .slice(-3)
              .toUpperCase()}`;

          const legacyPaid = Math.max(num(v.paid), num(v.paidAmount));

          return {
            id: invoiceId,
            visitId: v.visitId,
            patientId: v.patientId,
            date: v.date || v.createdAt || "",
            patient: {
              name: v.patientName || patientDoc.name || "Patient",
              phone: v.patientPhone || patientDoc.phone || "",
            },
            status,
            amount: total,
            items,
            tax,
            discount,
            payments,
            legacyPaid,
          };
        });

        normalized.sort((a, b) => String(b.date).localeCompare(String(a.date)));
        setInvoices(normalized);
        if (!selectedId && normalized.length) setSelectedId(normalized[0].id);
      } finally {
        if (first) {
          first = false;
          setLoading(false);
        }
      }
    });

    return () => unsub();
  }, [selectedId]);

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showSendLink, setShowSendLink] = useState(false);

  const selected = invoices.find((i) => i.id === selectedId) || invoices[0];

  /* -------- robust collected calculator -------- */
  const collectedFromInvoice = (i) => {
    const p = paidTotal(i.payments);
    const legacy = num(i.legacyPaid);
    const derived = i.status === "paid" && p === 0 ? num(i.amount) : 0;
    return Math.max(p, legacy, derived);
  };

  // aggregates
  const totals = useMemo(() => {
    const totalRevenue = invoices.reduce((s, i) => s + num(i.amount), 0);
    const collected = invoices.reduce((s, i) => s + collectedFromInvoice(i), 0);
    const outstanding = Math.max(0, totalRevenue - collected);
    const overdueCount = invoices.filter((i) => i.status === "overdue").length;
    return { totalRevenue, collected, outstanding, overdueCount };
  }, [invoices]);

  // Filtered view (search/paid/days filters)
  const filtered = useMemo(() => {
    let result = invoices;
    if (showPaidOnly) result = result.filter((i) => i.status === "paid");
    if (daysFilter)
      result = result.filter((i) => isWithinLastNDays(i.date, daysFilter));
    const q = query.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.patient.name.toLowerCase().includes(q) ||
          (i.patient.phone || "").toLowerCase().includes(q)
      );
    }
    return result;
  }, [invoices, query, showPaidOnly, daysFilter]);

  // reset page when filters/search change
  useEffect(() => {
    setPage(1);
  }, [query, showPaidOnly, daysFilter]);

  // pagination math
  const totalCount = filtered.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);

  // clamp page if list shrinks
  useEffect(() => {
    if (page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);

  // slice rows for current page
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, totalCount);
  const pageRows = filtered.slice(startIdx, endIdx);

  // keep details panel in sync with filtered/page changes
  useEffect(() => {
    if (loading) return;
    const hasSelected = filtered.some((i) => i.id === selectedId);
    if (!hasSelected) setSelectedId(filtered[0]?.id || "");
  }, [filtered, loading, selectedId]);

  // record payment
  const mkRef = () =>
    `PAY-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const addPayment = async ({
    invId,
    patientId,
    visitId,
    date,
    amount,
    method,
    notes,
  }) => {
    const payment = {
      method,
      ref: mkRef(),
      date,
      amount: num(amount),
      notes: notes || "",
      source: "manual", // Mark as manual payment
    };

    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== invId) return inv;
        const next = { ...inv, payments: [...inv.payments, payment] };
        const paid = paidTotal(next.payments);
        return { ...next, status: statusFrom(next.amount, paid) };
      })
    );

    try {
      if (!patientId || !visitId) throw new Error("Missing patientId/visitId");
      await updateDoc(doc(db, "patients", patientId, "visits", visitId), {
        payments: arrayUnion(payment),
      });
    } catch (e) {
      // rollback
      setInvoices((prev) =>
        prev.map((inv) => {
          if (inv.id !== invId) return inv;
          const reverted = {
            ...inv,
            payments: inv.payments.filter((p) => p.ref !== payment.ref),
          };
          const paid = paidTotal(reverted.payments);
          return { ...reverted, status: statusFrom(reverted.amount, paid) };
        })
      );
      alert("Failed to save payment: " + (e?.message || e));
    }
  };

  // line-items helpers for sidebar
  const subtotal = (inv) => subTotal(inv.items);
  const total = (inv) => computeTotals(inv.items, inv.tax, inv.discount);
  const dues = (inv) => total(inv) - paidTotal(inv.payments);

  /* ---------------- PDF ---------------- */
  const getEffectiveClinic = async () => {
    // If state already populated (e.g., after Settings page save), use it.
    if (
      clinic &&
      (clinic.name !== "Clinic" ||
        clinic.address ||
        clinic.phone ||
        clinic.email ||
        clinic.logoDataURL)
    ) {
      return clinic;
    }
    // Otherwise merge LS + Firestore on-demand
    const fs = await loadClinicFromFirestore();
    const ls = loadClinicFromLocalStorage();
    const merged = mergeClinic(fs, ls);
    // Cache for next time
    setClinic(merged);
    return merged;
  };

  const downloadPDF = async (inv) => {
    if (!inv) return;

    const effectiveClinic = await getEffectiveClinic();

    const money = (n) => `Rs ${num(n).toLocaleString("en-IN")}`;
    const paid = paidTotal(inv.payments || []);
    const due = Math.max(0, total(inv) - paid);

    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 48;

    // Header (with logo and full clinic details)
    let y = renderClinicHeader(doc, effectiveClinic, margin, margin);

    // ---- Section title ----
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Invoice Details", margin, y);
    y += 12;

    // Invoice meta
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "helvetica", fontSize: 10, cellPadding: 6 },
      head: [["Field", "Value"]],
      body: [
        ["Invoice #", inv.id || "-"],
        ["Visit ID", inv.visitId || "-"],
        ["Date", inv.date || "-"],
        ["Status", inv.status || "-"],
        ["Patient", inv.patient?.name || "-"],
        ["Phone", inv.patient?.phone || "-"],
      ],
    });
    y = doc.lastAutoTable.finalY + 16;

    // Items
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "courier", fontSize: 10, cellPadding: 6 },
      head: [["Line Items", "Amount"]],
      body: (inv.items || []).map((it) => [
        it?.label || "-",
        money(it?.amount),
      ]),
      columnStyles: { 1: { halign: "right" } },
    });
    y = doc.lastAutoTable.finalY;

    // Totals
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "plain",
      styles: { font: "courier", fontSize: 11, cellPadding: 4 },
      body: [
        ["Subtotal", money(subtotal(inv))],
        ["Tax", money(inv?.tax || 0)],
        ["Discount", money(inv?.discount || 0)],
        [
          { content: "Total", styles: { fontStyle: "bold" } },
          money(total(inv)),
        ],
      ],
      columnStyles: { 1: { halign: "right" } },
    });
    y = doc.lastAutoTable.finalY + 10;

    // Payments
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "courier", fontSize: 10, cellPadding: 6 },
      head: [["Method", "Reference", "Date", "Amount"]],
      body: (inv.payments || []).map((p) => [
        p?.method || "-",
        p?.ref || "-",
        p?.date || "-",
        money(p?.amount || 0),
        p?.source === "razorpay" ? "Razorpay" : "Manual",
      ]),
      columnStyles: { 3: { halign: "right" } },
    });
    y = doc.lastAutoTable.finalY;

    // Paid / Outstanding summary
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "plain",
      styles: { font: "courier", fontSize: 11, cellPadding: 4 },
      body: [
        ["Paid Total", money(paid)],
        [
          { content: "Outstanding", styles: { textColor: [200, 0, 0] } },
          {
            content: money(due),
            styles: { textColor: [200, 0, 0], halign: "right" },
          },
        ],
      ],
      columnStyles: { 1: { halign: "right" } },
    });

    const fileName = `${(inv.id || "invoice").replace(/[^\w.-]/g, "_")}.pdf`;
    doc.save(fileName);
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar
        onLogout={() => {
          localStorage.removeItem("loggedIn");
          window.location.href = "/login";
        }}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col md:ml-60 min-h-screen">
        <header className="flex items-center justify-between border-b bg-white px-3 sm:px-6 py-3 sm:py-4 sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <button
              className="md:hidden h-9 w-9 mr-1 grid place-items-center rounded hover:bg-gray-100"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <h1 className="text-base sm:text-lg font-medium">Payments</h1>
          </div>
          <div className="flex items-center gap-2">
            {/* Sync button - visible on all tabs */}
            <ChipButton
              icon={RefreshCw}
              onClick={handleSyncPayments}
              disabled={syncing}
            >
              {syncing ? "Syncing..." : "Sync"}
            </ChipButton>
            <div className="hidden sm:grid h-8 w-8 rounded-full bg-gray-800 text-white place-items-center text-xs">
              DR
            </div>
          </div>
        </header>

        <main className="px-3 sm:px-6 pt-0 sm:pt-6 pb-6">
          {/* KPI row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <StatCard
              label="TOTAL REVENUE"
              value={`₹ ${totals.totalRevenue.toLocaleString()}`}
              sub="+12% from last month"
              icon={<CheckCircle2 className="w-5 h-5 text-gray-700" />}
            />
            <StatCard
              label="COLLECTED"
              value={`₹ ${totals.collected.toLocaleString()}`}
              sub="+8% from last month"
              icon={<CheckCircle2 className="w-5 h-5 text-green-700" />}
              tone="green"
            />
            <StatCard
              label="OUTSTANDING"
              value={`₹ ${totals.outstanding.toLocaleString()}`}
              sub={`${invoices.length} invoices`}
              icon={<AlertTriangle className="w-5 h-5 text-rose-700" />}
              tone="red"
            />
            <StatCard
              label="OVERDUE PAYMENTS"
              value={totals.overdueCount}
              sub="Requires attention"
              icon={<AlertTriangle className="w-5 h-5 text-rose-700" />}
              tone="red"
            />
          </div>

          {/* Tabs + search */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <ChipButton
              active={tab === "invoices"}
              onClick={() => setTab("invoices")}
            >
              All Invoices
            </ChipButton>
            <ChipButton
              active={tab === "received"}
              onClick={() => setTab("received")}
            >
              Payments Received
            </ChipButton>
            <ChipButton
              active={tab === "links"}
              onClick={() => setTab("links")}
            >
              Payment Links
            </ChipButton>

            <div className="ml-auto w-full sm:w-[420px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search patients, invoices"
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Content by tab */}
          {tab === "links" ? (
            <PaymentLinks />
          ) : tab === "received" ? (
            <PaymentsReceived />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-6">
              {/* List */}
              <div className="rounded-xl border border-gray-200 bg-white">
                <div className="px-3 sm:px-4 py-3 flex items-center gap-2 border-b">
                  <ChipButton
                    active={showPaidOnly}
                    onClick={() => setShowPaidOnly((v) => !v)}
                  >
                    Paid Only
                  </ChipButton>

                  <div className="relative">
                    <ChipButton
                      active={!!daysFilter}
                      onClick={() => setShowDaysMenu((v) => !v)}
                      icon={CalendarDays}
                    >
                      {daysFilter ? `Last ${daysFilter} days` : "All Time"}
                    </ChipButton>
                    {showDaysMenu && (
                      <div className="absolute mt-1 w-40 bg-white border rounded-md shadow z-20">
                        {[7, 14, 30, 60].map((d) => (
                          <button
                            key={d}
                            onClick={() => {
                              setDaysFilter(d);
                              setShowDaysMenu(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-100 ${
                              daysFilter === d ? "bg-gray-50 font-medium" : ""
                            }`}
                          >
                            Last {d} days
                          </button>
                        ))}
                        <div className="border-t my-1" />
                        <button
                          onClick={() => {
                            setDaysFilter(null);
                            setShowDaysMenu(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"
                        >
                          All Time
                        </button>
                      </div>
                    )}
                  </div>

                  <ChipButton
                    onClick={() => setShowExportModal(true)}
                    icon={Download}
                  >
                    Export CSV
                  </ChipButton>

                  {/* Pagination controls (desktop) */}
                  <div className="ml-auto hidden sm:flex items-center gap-2 text-xs text-gray-500">
                    <span className="mr-1">
                      {totalCount > 0
                        ? `Showing ${startIdx + 1}–${endIdx} of ${totalCount}`
                        : "No results"}
                    </span>
                    <button
                      className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                    >
                      <ChevronLeft size={14} />
                      Previous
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

                {/* Desktop header */}
                <div className="hidden md:grid grid-cols-[140px_1fr_120px_1fr_100px_90px_80px] px-4 py-2 text-[12px] text-gray-500 border-b bg-gray-50">
                  <div>Invoice #</div>
                  <div>Patient</div>
                  <div>Date</div>
                  <div>Treatments</div>
                  <div className="text-left">Amount</div>
                  <div>Status</div>
                  <div className="text-right">Actions</div>
                </div>

                {/* Desktop rows */}
                <ul className="hidden md:block divide-y" aria-busy={loading}>
                  {loading ? (
                    <li className="py-12">
                      <div className="flex items-center justify-center">
                        <Spinner size={28} />
                      </div>
                    </li>
                  ) : pageRows.length ? (
                    pageRows.map((inv) => (
                      <li
                        key={inv.id}
                        onClick={() => setSelectedId(inv.id)}
                        className={`grid grid-cols-[140px_1fr_120px_1fr_100px_90px_80px] items-center px-4 py-3 text-sm cursor-pointer ${
                          selectedId === inv.id
                            ? "bg-gray-50"
                            : "bg-white hover:bg-gray-50/60"
                        }`}
                      >
                        <div className="text-gray-800">{inv.id}</div>
                        <div>
                          <div className="font-medium text-gray-800">
                            {inv.patient.name}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            {inv.patient.phone}
                          </div>
                        </div>
                        <div className="text-gray-700">{inv.date || "—"}</div>
                        <div className="text-gray-700">
                          {(inv.items || []).slice(0, 2).map((t, idx) => (
                            <div key={idx} className={idx ? "mt-0.5" : ""}>
                              {t.label}
                            </div>
                          ))}
                        </div>
                        <div className="text-left text-gray-800">
                          ₹{num(inv.amount).toLocaleString()}
                        </div>
                        <div>
                          {inv.status === "paid" && (
                            <Badge tone="success">paid</Badge>
                          )}
                          {inv.status === "partial" && (
                            <Badge tone="warning">partial</Badge>
                          )}
                          {inv.status === "overdue" && (
                            <Badge tone="danger">overdue</Badge>
                          )}
                        </div>
                        <div className="text-right">
                          <button
                            className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 text-xs hover:bg-gray-50"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(inv.id);
                            }}
                          >
                            View
                          </button>
                        </div>
                      </li>
                    ))
                  ) : (
                    <li className="py-10 text-center text-gray-500">
                      No invoices found
                    </li>
                  )}
                </ul>

                {/* Mobile card list */}
                <ul className="md:hidden divide-y" aria-busy={loading}>
                  {loading ? (
                    <li className="py-10">
                      <div className="flex items-center justify-center">
                        <Spinner size={28} />
                      </div>
                    </li>
                  ) : (
                    pageRows.map((inv) => (
                      <li
                        key={inv.id}
                        className={`px-3 py-3 ${
                          selectedId === inv.id ? "bg-gray-50" : "bg-white"
                        }`}
                        onClick={() => setSelectedId(inv.id)}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs text-gray-500">
                              {inv.id}
                            </div>
                            <div className="text-sm font-medium text-gray-900 truncate">
                              {inv.patient.name}
                            </div>
                            <div className="text-xs text-gray-500">
                              {inv.patient.phone}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-semibold text-gray-900">
                              ₹{num(inv.amount).toLocaleString()}
                            </div>
                            <div className="mt-1">
                              {inv.status === "paid" && (
                                <Badge tone="success">paid</Badge>
                              )}
                              {inv.status === "partial" && (
                                <Badge tone="warning">partial</Badge>
                              )}
                              {inv.status === "overdue" && (
                                <Badge tone="danger">overdue</Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="text-xs text-gray-500 truncate">
                            {(inv.items || [])
                              .slice(0, 2)
                              .map((t) => t.label)
                              .join(" • ") || "—"}
                          </div>
                          <button
                            className="ml-3 inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 text-xs hover:bg-gray-50"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(inv.id);
                            }}
                          >
                            View
                          </button>
                        </div>
                        <div className="mt-1 text-[11px] text-gray-400">
                          {inv.date || "—"}
                        </div>
                      </li>
                    ))
                  )}
                </ul>

                {!loading && (
                  <div className="px-3 sm:px-4 py-2 text-xs text-gray-500 border-t flex items-center justify-between">
                    <span>
                      {totalCount > 0
                        ? `Showing ${
                            startIdx + 1
                          }–${endIdx} of ${totalCount} invoices`
                        : "No invoices"}
                    </span>
                    {/* Pagination controls (mobile) */}
                    <div className="sm:hidden flex items-center gap-2">
                      <button
                        className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={safePage <= 1}
                      >
                        <ChevronLeft size={14} />
                        Prev
                      </button>
                      <span className="inline-flex items-center justify-center min-w-[2rem] h-7 rounded border border-gray-200 bg-white">
                        {safePage}/{pageCount}
                      </span>
                      <button
                        className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
                        onClick={() =>
                          setPage((p) => Math.min(pageCount, p + 1))
                        }
                        disabled={safePage >= pageCount}
                      >
                        Next
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Detail */}
              <aside className="rounded-xl border border-gray-200 bg-white">
                <header className="px-5 py-3 border-b">
                  <h3 className="text-sm font-semibold">Invoice Details</h3>
                </header>

                {selected ? (
                  <div className="p-4 space-y-4 text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Meta label="Invoice #" value={selected.id} />
                      <Meta label="Visit ID" value={selected.visitId} />
                      <Meta label="Date" value={selected.date || "—"} />
                      <Meta label="Patient" value={selected.patient.name} />
                      <Meta label="Phone" value={selected.patient.phone} />
                      <Meta
                        label="Status"
                        value={
                          selected.status === "paid" ? (
                            <Badge tone="success">paid</Badge>
                          ) : selected.status === "partial" ? (
                            <Badge tone="warning">partial</Badge>
                          ) : (
                            <Badge tone="danger">overdue</Badge>
                          )
                        }
                      />
                    </div>

                    <Section title="Line Items">
                      {(selected.items || []).map((it, i) => (
                        <ListRow
                          key={i}
                          label={it.label}
                          value={`₹${num(it.amount).toLocaleString()}`}
                        />
                      ))}
                      <ListRow
                        label="Subtotal"
                        value={`₹${subTotal(selected.items).toLocaleString()}`}
                      />
                      <ListRow
                        label="Tax"
                        value={`₹${num(selected.tax).toLocaleString()}`}
                      />
                      <ListRow
                        label="Discount"
                        value={`₹${num(selected.discount).toLocaleString()}`}
                      />
                      <ListRow
                        label="Total"
                        value={`₹${computeTotals(
                          selected.items,
                          selected.tax,
                          selected.discount
                        ).toLocaleString()}`}
                        strong
                        shaded
                      />
                    </Section>

                    <div className="border rounded-lg overflow-hidden">
                      <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
                        Payments
                      </div>
                      <div className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] px-3 py-1.5 text-[12px] text-gray-500 border-b">
                        <div>Method</div>
                        <div>Reference</div>
                        <div>Date</div>
                        <div className="text-right">Amount</div>
                        <div className="text-center">Source</div>
                      </div>
                      <ul>
                        {(selected.payments || []).map((p, i) => (
                          <li
                            key={i}
                            className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] px-3 py-1.5 border-b last:border-b-0"
                          >
                            <div>{p.method}</div>
                            <div className="truncate">{p.ref}</div>
                            <div>{p.date}</div>
                            <div className="text-right">
                              ₹{num(p.amount).toLocaleString()}
                            </div>
                            <div className="text-center">
                              {p.source === "razorpay" ? (
                                <Badge tone="success" className="text-[10px]">
                                  RPay
                                </Badge>
                              ) : (
                                <Badge className="text-[10px]">Manual</Badge>
                              )}
                            </div>
                          </li>
                        ))}
                        <li className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] px-3 py-1.5 bg-gray-50">
                          <div className="text-gray-700">Paid Total</div>
                          <div />
                          <div />
                          <div className="text-right text-green-700">
                            ₹{paidTotal(selected.payments).toLocaleString()}
                          </div>
                          <div />
                        </li>
                        <li className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] px-3 py-1.5">
                          <div className="text-gray-700">Outstanding</div>
                          <div />
                          <div />
                          <div className="text-right text-rose-600">
                            ₹
                            {(
                              computeTotals(
                                selected.items,
                                selected.tax,
                                selected.discount
                              ) - paidTotal(selected.payments)
                            ).toLocaleString()}
                          </div>
                          <div />
                        </li>
                      </ul>
                    </div>

                    <div className="border rounded-lg overflow-hidden">
                      <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
                        Actions
                      </div>
                      <div className="p-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
                          onClick={() => downloadPDF(selected)}
                        >
                          <Download size={16} /> Download PDF
                        </button>
                        <button
                          type="button"
                          disabled={
                            computeTotals(
                              selected.items,
                              selected.tax,
                              selected.discount
                            ) -
                              paidTotal(selected.payments) <=
                            0
                          }
                          className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-60"
                          onClick={() => setShowRecordModal(true)}
                        >
                          <CreditCard size={16} /> Record Payment
                        </button>
                        <button
                          type="button"
                          className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
                          onClick={() => setShowSendLink(true)}
                        >
                          <Send size={16} /> Send Payment Link
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 h-56 text-sm text-gray-500 flex items-center justify-center">
                    Select an invoice to view details
                  </div>
                )}
              </aside>
            </div>
          )}
        </main>
      </div>

      {/* Record Payment Modal */}
      {showRecordModal && selected && (
        <RecordPaymentModal
          invoice={{
            invoiceNo: selected.id,
            patient: selected.patient.name,
            date: selected.date,
            items: selected.items,
            payments: selected.payments,
          }}
          outstanding={dues(selected)}
          onClose={() => setShowRecordModal(false)}
          onSave={({ date, amount, method, notes }) => {
            addPayment({
              invId: selected.id,
              patientId: selected.patientId,
              visitId: selected.visitId,
              date,
              amount,
              method,
              notes,
            });
            setShowRecordModal(false);
          }}
        />
      )}

      {/* Send Link Modal */}
      {showSendLink && selected && (
        <SendPaymentLinkModal
          patient={{
            name: selected.patient.name,
            phone: selected.patient.phone,
            id: selected.patientId, // <-- ADD THIS LINE
            visitId: selected.visitId, // <-- ADD THIS LINE
          }}
          invoices={invoices.map((inv) => ({
            id: inv.id,
            label: `${inv.id} — ₹${num(inv.amount).toLocaleString()} (${
              inv.patient.name
            })`,
          }))}
          defaultInvoiceId={selected.id}
          amountInRupees={Math.max(1, dues(selected))}
          onClose={() => setShowSendLink(false)}
          onSendSuccess={() => setShowSendLink(false)}
        />
      )}

      {/* Export CSV Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowExportModal(false)}
          />
          <div className="relative w-[360px] max-w-[94vw] rounded-2xl bg-white shadow-xl border border-gray-200">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <div className="text-sm font-semibold">Export Invoices</div>
              <button
                className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100"
                onClick={() => setShowExportModal(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <div className="text-[11px] text-gray-500 mb-1">From Date</div>
                <input
                  type="date"
                  value={exportFrom}
                  onChange={(e) => setExportFrom(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <div className="text-[11px] text-gray-500 mb-1">To Date</div>
                <input
                  type="date"
                  value={exportTo}
                  onChange={(e) => setExportTo(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
                />
              </div>
            </div>
            <div className="px-5 py-4 border-t flex items-center justify-end gap-2">
              <button
                className="inline-flex items-center rounded-md border px-4 h-10 text-sm hover:bg-gray-50"
                onClick={() => setShowExportModal(false)}
              >
                Cancel
              </button>
              <button
                className="inline-flex items-center rounded-md bg-black text-white px-4 h-10 text-sm"
                onClick={() => {
                  const baseList = filtered;
                  const from = exportFrom ? new Date(exportFrom) : null;
                  const to = exportTo ? new Date(exportTo) : null;

                  const withinRange = (inv) => {
                    if (!from && !to) return true;
                    const d = new Date(inv.date);
                    if (from && d < from) return false;
                    if (to && d > to) return false;
                    return true;
                  };

                  const header = [
                    "Invoice #",
                    "Visit ID",
                    "Patient",
                    "Phone",
                    "Date",
                    "Status",
                    "Treatments",
                    "Subtotal",
                    "Tax",
                    "Discount",
                    "Total",
                    "Paid",
                    "Outstanding",
                    "Payments",
                  ];

                  const rows = baseList.filter(withinRange).map((inv) => {
                    const sub = subTotal(inv.items);
                    const tot = computeTotals(inv.items, inv.tax, inv.discount);
                    const paid = paidTotal(inv.payments);
                    const due = Math.max(0, tot - paid);

                    const treatments = (inv.items || [])
                      .map((it) => (it?.label ?? "").toString().trim())
                      .filter(Boolean)
                      .join(" | ");

                    const paymentsCompact = (inv.payments || [])
                      .map((p) => {
                        const a = num(p.amount);
                        const m = p.method || "-";
                        const r = p.ref || "-";
                        const d = toYMD(p.date);
                        const source = p.source === "razorpay" ? "R" : "M";
                        return `${source}:${m}:${a}${r ? `(${r})` : ""}${
                          d ? ` @ ${d}` : ""
                        }`;
                      })
                      .join(" | ");

                    return [
                      inv.id || "",
                      inv.visitId || "",
                      inv.patient?.name || "",
                      inv.patient?.phone || "",
                      excelSafeDate(inv.date || ""),
                      inv.status || "",
                      treatments,
                      sub,
                      num(inv.tax),
                      num(inv.discount),
                      tot,
                      paid,
                      due,
                      paymentsCompact,
                    ];
                  });

                  const csv = [header, ...rows]
                    .map((line) => line.map(csvEscape).join(","))
                    .join("\n");

                  const blob = new Blob(["\ufeff", csv], {
                    type: "text/csv;charset=utf-8;",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  const fromName = exportFrom || "all";
                  const toName = exportTo || "all";
                  a.download = `invoices_${fromName}_${toName}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  URL.revokeObjectURL(url);
                  document.body.removeChild(a);

                  setShowExportModal(false);
                }}
              >
                Export
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
