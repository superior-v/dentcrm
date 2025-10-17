import { useEffect, useMemo, useRef, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  DollarSign,
  Filter,
  Plus,
  Download,
  Eye,
  RotateCw,
  ChevronDown,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import RecordPaymentModal from "./RecordPaymentModal";
import SendPaymentLinkModal from "./SendPaymentLinkModal";

// Firestore
import { db } from "../firebase";
import {
  collection,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  serverTimestamp,
  increment,
} from "firebase/firestore";

/* ---------- tiny UI bits ---------- */
const Badge = ({ children, tone = "gray" }) => {
  const map = {
    gray: "bg-gray-100 text-gray-700",
    green: "bg-green-50 text-green-700",
    blue: "bg-blue-50 text-blue-700",
    red: "bg-rose-50 text-rose-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] ${map[tone]}`}
    >
      {children}
    </span>
  );
};

const StatusBadge = ({ status = "success" }) => {
  const s = String(status || "").toLowerCase();
  if (s === "success" || s === "captured" || s === "authorized")
    return <Badge tone="green">success</Badge>;
  if (s === "refunded") return <Badge tone="blue">refunded</Badge>;
  if (s === "failed") return <Badge tone="red">failed</Badge>;
  return <Badge>pending</Badge>;
};

const MethodBadge = ({ method }) => <Badge tone="gray">{method || "-"}</Badge>;

const IconButton = ({ label, children, ...props }) => (
  <Tooltip.Root delayDuration={150}>
    <Tooltip.Trigger asChild>
      <button
        type="button"
        className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-gray-700"
        aria-label={label}
        {...props}
      >
        {children}
      </button>
    </Tooltip.Trigger>
    <Tooltip.Content
      sideOffset={6}
      className="rounded bg-black px-2 py-1 text-xs text-white shadow"
    >
      {label}
    </Tooltip.Content>
  </Tooltip.Root>
);

/* ---------- helpers ---------- */
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const isoToYmd = (iso) =>
  iso ? new Date(iso).toISOString().slice(0, 10) : "—";

/* Normalize backend items (from /api/payments/received) to our row shape */
function normalizePayment(p) {
  return {
    id: p.id,
    date: p.date || isoToYmd(new Date(p.createdAt * 1000).toISOString()),
    amount: Number(p.amount || 0),
    method: p.method || "-",
    status: p.status || "pending",
    invoice: p.appliedTo || "—",
    patientLabel: p.patient || "—",
    _src: "api",
  };
}

/* Fuzzy patient-name match */
function matchesPatient(row, patient) {
  const a = (row.patientLabel || "").trim().toLowerCase();
  const b = (patient?.name || "").trim().toLowerCase();
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/* Canonicalize methods into 4 buckets */
function canonicalMethod(method) {
  const s = String(method || "")
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s.includes("upi")) return "upi";
  if (
    s.includes("card") ||
    s.includes("visa") ||
    s.includes("master") ||
    s.includes("amex") ||
    s.includes("rupay")
  )
    return "card";
  if (
    s.includes("netbanking") ||
    s.includes("bank") ||
    s.includes("neft") ||
    s.includes("rtgs") ||
    s.includes("imps") ||
    s.includes("transfer")
  )
    return "bank";
  if (s.includes("cash")) return "cash";
  return "other";
}

const METHOD_LABEL = {
  all: "All methods",
  upi: "UPI",
  card: "Card",
  cash: "Cash",
  bank: "Bank Transfer",
};

/** Fetch helper that won’t crash on HTML responses */
async function smartGetJSON(url) {
  const res = await fetch(url);
  const ct = res.headers.get("content-type") || "";
  const body = await res.text();
  if (!ct.toLowerCase().includes("application/json")) {
    const path = (() => {
      try {
        return new URL(url).pathname;
      } catch {
        return url;
      }
    })();
    throw new Error(`${res.status} ${res.statusText} at ${path}`);
  }
  let json;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error(`Invalid JSON from ${url}`);
  }
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json;
}

/* Compute a visit's billed total from items + tax − discount (fallbacks supported) */
function visitTotal(v) {
  if (Number.isFinite(Number(v?.total))) return Number(v.total) || 0;
  const line = Array.isArray(v?.items)
    ? v.items.reduce(
        (s, it) => s + (Number(it.amount ?? it.price ?? 0) || 0),
        0
      )
    : 0;
  const tax = Number(v?.tax ?? v?.taxAmount ?? 0) || 0;
  const discount = Number(v?.discount ?? v?.discountAmount ?? 0) || 0;
  return Math.max(0, line + tax - discount);
}

export default function Payments({ patient }) {
  // API rows (Razorpay)
  const [apiRows, setApiRows] = useState([]);
  // FS rows (from visits payments + ad-hoc payments)
  const [fsRows, setFsRows] = useState([]);

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");

  // method filter state
  const [methodFilter, setMethodFilter] = useState("all");

  // menu state & refs
  const [methodMenuOpen, setMethodMenuOpen] = useState(false);
  const methodMenuRef = useRef(null);
  const methodTriggerRef = useRef(null);
  const [menuPos, setMenuPos] = useState({
    top: 0,
    left: 0,
    width: 224,
    maxHeight: 320,
  });

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showSendLink, setShowSendLink] = useState(false);

  const [linkInvoiceIds, setLinkInvoiceIds] = useState([]);
  const base =
    (import.meta.env.VITE_API_BASE_URL &&
      import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")) ||
    "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net";

  // pagination
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);

  // NEW: billed total computed from visits (line items + tax − discount)
  const [billedFromVisits, setBilledFromVisits] = useState(0);

  // Close method popover on outside click
  useEffect(() => {
    function onDocClick(e) {
      if (
        methodMenuOpen &&
        methodMenuRef.current &&
        !methodMenuRef.current.contains(e.target)
      ) {
        setMethodMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [methodMenuOpen]);

  // Close on scroll/resize (so fixed menu doesn't drift)
  useEffect(() => {
    if (!methodMenuOpen) return;
    const handler = () => setMethodMenuOpen(false);
    window.addEventListener("scroll", handler, { passive: true });
    window.addEventListener("resize", handler);
    return () => {
      window.removeEventListener("scroll", handler);
      window.removeEventListener("resize", handler);
    };
  }, [methodMenuOpen]);

  function openMethodMenu() {
    try {
      const r = methodTriggerRef.current?.getBoundingClientRect();
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;

      const width = Math.min(224, vw - 24);
      const rawLeft = r ? r.left : 12;
      const left = Math.min(Math.max(12, rawLeft), vw - width - 12);

      const spaceBelow = r ? vh - (r.bottom + 8) - 12 : vh - 100;
      const spaceAbove = r ? r.top - 8 - 12 : 100;
      const shouldOpenUp = spaceBelow < 220 && spaceAbove > spaceBelow;

      const maxHeight = Math.min(
        320,
        Math.max(160, shouldOpenUp ? spaceAbove : spaceBelow)
      );

      const top = shouldOpenUp
        ? Math.max(12, (r ? r.top : 56) - 8 - maxHeight)
        : Math.min(vh - 12 - maxHeight, (r ? r.bottom : 48) + 8);

      setMenuPos({ top, left, width, maxHeight });
    } finally {
      setMethodMenuOpen(true);
    }
  }

  /* -------- Load payments (Razorpay) -------- */
  const load = async () => {
    setErr("");
    setLoading(true);
    try {
      const endpoints = [
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getReceivedPayments`,
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getReceivedPayments`,
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getReceivedPayments`,
      ];

      let data = null;
      let lastError = null;

      for (const url of endpoints) {
        try {
          data = await smartGetJSON(url);
          break;
        } catch (e) {
          lastError = e;
        }
      }
      if (!data) throw lastError || new Error("Failed to load payments");

      const all = (data.items || []).map(normalizePayment);
      const mine = patient
        ? all.filter((r) => matchesPatient(r, patient))
        : all;
      mine.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
      setApiRows(mine);
    } catch (e) {
      setErr(
        String(e?.message || e)
          .replace(/^\s+|\s+$/g, "")
          .replace(/^TypeError:\s*/i, "")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const start = Date.now();
    const id = setInterval(() => {
      if (Date.now() - start > 2 * 60 * 1000) return clearInterval(id);
      load();
    }, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient?.id, patient?.name]);

  /* -------- FS listeners: visits payments + ad-hoc payments -------- */
  useEffect(() => {
    if (!patient?.id) return;

    // Payments embedded in visits + compute billedFromVisits
    const unsubVisits = onSnapshot(
      collection(db, "patients", patient.id, "visits"),
      (qs) => {
        const rows = [];
        let billed = 0;

        qs.docs.forEach((d) => {
          const v = d.data() || {};
          billed += visitTotal(v);

          const invId =
            v.invoiceNo ||
            `INV-${String(d.id).slice(0, 4).toUpperCase()}${String(d.id)
              .slice(-3)
              .toUpperCase()}`;
          (v.payments || []).forEach((p, i) => {
            rows.push({
              id: p.ref || `pay_${d.id}_${i}`,
              date: p.date || v.date || "",
              amount: Number(p.amount || 0),
              method: p.method || p.mode || "-",
              status: "success",
              invoice: invId,
              patientLabel: patient.name || "—",
              _src: "fs-visit",
            });
          });
        });

        setBilledFromVisits(billed);
        setFsRows((prev) => {
          const others = prev.filter((r) => r._src !== "fs-visit");
          return [...others, ...rows];
        });
      }
    );

    // Optional ad-hoc payments
    const unsubAdhoc = onSnapshot(
      collection(db, "patients", patient.id, "payments"),
      (qs) => {
        const rows = qs.docs.map((d) => {
          const p = d.data() || {};
          return {
            id: p.id || d.id,
            date: p.date || "",
            amount: Number(p.amount || 0),
            method: p.method || "-",
            status: "success",
            invoice: p.invoice || "—",
            patientLabel: patient.name || "—",
            _src: "fs-adhoc",
          };
        });
        setFsRows((prev) => {
          const others = prev.filter((r) => r._src !== "fs-adhoc");
          return [...others, ...rows];
        });
      }
    );

    return () => {
      unsubVisits();
      unsubAdhoc();
    };
  }, [patient?.id, patient?.name]);

  /* -------- Also look for invoiceId on patient’s payment links -------- */
  useEffect(() => {
    const run = async () => {
      try {
        const res = await smartGetJSON(
          `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getPaymentLinks`
        );
        const data = res;

        const myName = (patient?.name || "").toLowerCase();
        const ids = new Set();

        (data.items || []).forEach((pl) => {
          const who = (
            pl.patient ||
            pl.customer?.name ||
            pl.notes?.patientName ||
            ""
          ).toLowerCase();
          if (!myName || !who || !(who === myName || who.includes(myName)))
            return;

          const inv =
            pl?.notes?.invoiceId ||
            pl?.notes?.invoice_id ||
            (typeof pl?.appliedTo === "string" ? pl.appliedTo : "");
          if (inv && inv !== "—") ids.add(inv);
        });

        setLinkInvoiceIds(Array.from(ids));
      } catch {
        // ignore silently
      }
    };
    run();
  }, [base, patient?.name]);

  /* -------- Combine API + Firestore rows -------- */
  const rows = useMemo(() => {
    const all = [...apiRows, ...fsRows];
    all.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
    return all;
  }, [apiRows, fsRows]);

  /* -------- KPIs -------- */
  const paidSuccessful = useMemo(
    () =>
      rows
        .filter((r) =>
          ["success", "captured", "authorized"].includes(
            String(r.status || "").toLowerCase()
          )
        )
        .reduce((s, r) => s + (r.amount || 0), 0),
    [rows]
  );

  const hasPatientBalance = Number.isFinite(Number(patient?.balance));
  const billedFromPatient = hasPatientBalance
    ? paidSuccessful + Number(patient.balance)
    : undefined;

  const totalBilled =
    billedFromPatient !== undefined
      ? billedFromPatient
      : billedFromVisits > 0
      ? billedFromVisits
      : paidSuccessful;

  const outstanding = hasPatientBalance
    ? Math.max(0, Number(patient.balance))
    : Math.max(0, totalBilled - paidSuccessful);

  /* -------- Derived invoice options for SendPaymentLinkModal -------- */
  const invoicesFromPayments = useMemo(() => {
    const ids = new Set();
    rows.forEach((r) => {
      const inv = String(r.invoice || "").trim();
      if (inv && inv !== "—" && inv.toLowerCase() !== "none") ids.add(inv);
    });
    return Array.from(ids);
  }, [rows]);

  const invoiceOptions = useMemo(() => {
    const unique = new Set([
      ...invoicesFromPayments,
      ...linkInvoiceIds.filter(Boolean),
    ]);
    return [...Array.from(unique).map((id) => ({ id, label: id }))];
  }, [invoicesFromPayments, linkInvoiceIds, outstanding]);

  /* -------- Method counts (for menu) -------- */
  const methodCounts = useMemo(() => {
    const c = { upi: 0, card: 0, cash: 0, bank: 0 };
    rows.forEach((r) => {
      const k = canonicalMethod(r.method);
      if (k in c) c[k]++;
    });
    return c;
  }, [rows]);

  /* -------- Search + Method filters -------- */
  const filtered = useMemo(() => {
    let list = rows;

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((t) => {
        const blob =
          `${t.id} ${t.date} ${t.method} ${t.status} ${t.invoice} ${t.patientLabel}`.toLowerCase();
        return blob.includes(q);
      });
    }

    if (methodFilter !== "all") {
      list = list.filter((t) => canonicalMethod(t.method) === methodFilter);
    }
    return list;
  }, [rows, query, methodFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, methodFilter]);

  const totalCount = filtered.length;
  const PAGE_SIZE_LOCAL = PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE_LOCAL));
  const safePage = Math.min(page, pageCount);
  useEffect(() => {
    if (safePage !== page) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);
  const startIdx = (safePage - 1) * PAGE_SIZE_LOCAL;
  const endIdx = Math.min(startIdx + PAGE_SIZE_LOCAL, totalCount);
  const pageRows = filtered.slice(startIdx, endIdx);

  /* -------- Manual record handler (persist to Firestore) -------- */
  const handleRecordPayment = async ({ date, amount, method, notes }) => {
    try {
      if (!patient?.id) throw new Error("Missing patient id");
      const amt = Number(amount || 0);

      await addDoc(collection(db, "patients", patient.id, "payments"), {
        id: `PAY-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        date: date || isoToYmd(new Date().toISOString()),
        amount: amt,
        method: method || "-",
        status: "success",
        invoice: "—",
        note: notes || "",
        createdAt: new Date().toISOString(),
      });

      // keep the top-level patient balance in sync
      await updateDoc(doc(db, "patients", patient.id), {
        balance: increment(-amt),
        updatedAt: serverTimestamp(),
      });

      setShowRecordModal(false);
    } catch (e) {
      alert("Failed to record payment: " + (e?.message || e));
    }
  };

  /* -------- Export CSV (Date forced to TEXT) -------- */
  const exportCSV = () => {
    const head = ["Pay-ID", "Date", "Amount", "Method", "Status", "Invoice"];
    const asText = (s) => (s ? "'" + s : "");
    const lines = filtered.map((t) => [
      t.id,
      asText(t.date || ""),
      Number(t.amount || 0),
      t.method || "",
      String(t.status || "").toLowerCase(),
      t.invoice || "",
    ]);
    const esc = (cell) => {
      if (cell === null || cell === undefined) return "";
      const s = String(cell);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [head, ...lines]
      .map((row) => row.map(esc).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const filenameBase =
      (patient?.name ? patient.name.replace(/[^\w.-]/g, "_") + "_" : "") +
      "payments";
    a.href = url;
    a.download = `${filenameBase}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!patient) {
    return (
      <div className="rounded-xl border bg-white p-4 text-sm text-gray-500">
        Loading patient…
      </div>
    );
  }

  return (
    <Tooltip.TooltipProvider>
      <div className="space-y-4">
        {/* KPI cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border bg-white">
            <div className="px-4 py-3 border-b text-sm flex items-center gap-2 text-gray-600">
              <DollarSign size={16} className="text-gray-400" /> Total Billed
            </div>
            <div className="px-4 py-4 text-lg font-medium">
              {fmtINR(totalBilled)}
            </div>
          </div>

          <div className="rounded-xl border bg-white">
            <div className="px-4 py-3 border-b text-sm flex items-center gap-2 text-green-600">
              <DollarSign size={16} className="text-green-500" /> Total Paid
            </div>
            <div className="px-4 py-4 text-lg font-medium text-green-600">
              {fmtINR(paidSuccessful)}
            </div>
          </div>

          <div className="rounded-xl border bg-white">
            <div className="px-4 py-3 border-b text-sm flex items-center gap-2 text-red-600">
              <DollarSign size={16} className="text-red-500" /> Outstanding
            </div>
            <div className="px-4 py-4 text-lg font-medium text-red-600">
              {fmtINR(Math.max(0, outstanding))}
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex-1">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search transactions, invoices, method"
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
            />
          </div>

          <div className="flex gap-2 items-center">
            {/* Method filter button + menu */}
            <div className="relative" ref={methodMenuRef}>
              <button
                ref={methodTriggerRef}
                type="button"
                onClick={() =>
                  methodMenuOpen ? setMethodMenuOpen(false) : openMethodMenu()
                }
                className={`inline-flex items-center gap-2 rounded-md border px-3 h-10 text-sm hover:bg-gray-50 ${
                  methodFilter !== "all" ? "border-gray-400" : "border-gray-200"
                }`}
              >
                <Filter size={16} />
                {METHOD_LABEL[methodFilter] || "All methods"}
                <ChevronDown size={14} className="opacity-70" />
              </button>

              {methodMenuOpen && (
                <div
                  className="fixed z-50 rounded-lg border border-gray-200 bg-white shadow-lg p-1 overflow-auto"
                  style={{
                    top: menuPos.top,
                    left: menuPos.left,
                    width: menuPos.width,
                    maxHeight: menuPos.maxHeight,
                  }}
                >
                  {[
                    ["all", `All methods (${filtered.length}/${rows.length})`],
                    ["upi", `UPI (${methodCounts.upi})`],
                    ["card", `Card (${methodCounts.card})`],
                    ["cash", `Cash (${methodCounts.cash})`],
                    ["bank", `Bank Transfer (${methodCounts.bank})`],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-sm hover:bg-gray-50 ${
                        methodFilter === val ? "bg-gray-100" : ""
                      }`}
                      onClick={() => {
                        setMethodFilter(val);
                        setMethodMenuOpen(false);
                      }}
                    >
                      <span>{label}</span>
                      {methodFilter === val ? <Check size={14} /> : null}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={load}
              className="inline-flex items-center gap-2 rounded-md border px-3 h-10 text-sm hover:bg-gray-50"
              title="Refresh"
            >
              <RotateCw size={16} /> {loading ? "Refreshing…" : "Refresh"}
            </button>

            <button
              onClick={() => setShowRecordModal(true)}
              className="inline-flex flex-1 sm:flex-none justify-center items-center gap-2 rounded-md border px-3 h-10 text-sm hover:bg-gray-50"
            >
              <Plus size={16} /> Record Payment
            </button>
            <button
              onClick={() => setShowSendLink(true)}
              className="inline-flex flex-1 sm:flex-none justify-center items-center gap-2 rounded-md bg-black text-white px-3 h-10 text-sm hover:opacity-90"
            >
              Send Payment Link
            </button>

            <button
              onClick={exportCSV}
              className="hidden sm:inline-flex items-center gap-2 rounded-md border px-3 h-10 text-sm hover:bg-gray-50"
            >
              <Download size={16} /> Export
            </button>
          </div>
        </div>

        {/* Table / List */}
        <div className="rounded-xl border bg-white overflow-hidden">
          <div className="px-4 py-3 border-b text-sm">
            {loading
              ? "Loading payments…"
              : `${totalCount} transaction${totalCount !== 1 ? "s" : ""}`}
            {totalCount > 0 && !loading ? (
              <span className="ml-2 text-gray-500">
                • Showing {totalCount === 0 ? 0 : startIdx + 1}–{endIdx}
              </span>
            ) : null}
            {err ? <span className="ml-2 text-rose-600">• {err}</span> : null}
          </div>

          {/* Desktop header */}
          <div className="hidden md:grid grid-cols-[140px_140px_1fr_140px_140px_1fr_100px] px-4 py-2 text-[12px] text-gray-500 border-b bg-gray-50">
            <div>Pay-ID</div>
            <div className="text-center">Date</div>
            <div className="text-center">Amount</div>
            <div>Method</div>
            <div>Status</div>
            <div>Invoice</div>
            <div>Actions</div>
          </div>

          <ul className="divide-y">
            {!loading && pageRows.length === 0 ? (
              <li className="px-4 py-6 text-sm text-gray-500">
                No transactions yet.
              </li>
            ) : null}

            {pageRows.map((t) => (
              <li key={`${t._src}-${t.id}-${t.date}-${t.amount}`}>
                {/* Desktop row */}
                <div className="hidden md:grid grid-cols-[140px_140px_1fr_140px_140px_1fr_100px] items-center px-4 py-3 text-sm">
                  <div className="text-gray-800">{t.id}</div>
                  <div className="text-center text-gray-700">{t.date}</div>
                  <div className="text-center font-medium text-green-600">
                    {fmtINR(t.amount)}
                  </div>
                  <div>
                    <MethodBadge method={t.method} />
                  </div>
                  <div>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="text-gray-700">{t.invoice}</div>
                  <div className="flex items-center gap-1 justify-left">
                    <IconButton label="View">
                      <Eye size={16} />
                    </IconButton>
                  </div>
                </div>

                {/* Mobile card */}
                <div className="md:hidden px-4 py-3 text-sm space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-gray-500">Pay-ID</div>
                      <div className="font-medium text-gray-800 break-all">
                        {t.id}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-gray-500">Amount</div>
                      <div className="font-semibold text-green-600">
                        {fmtINR(t.amount)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="text-gray-700">
                      <span className="text-[11px] text-gray-500 mr-1">
                        Date:
                      </span>
                      {t.date}
                    </div>
                    <div className="flex items-center gap-2">
                      <MethodBadge method={t.method} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="text-gray-700">
                      <span className="text-[11px] text-gray-500 mr-1">
                        Invoice:
                      </span>
                      {t.invoice}
                    </div>
                    <div className="flex items-center gap-1">
                      <IconButton label="View">
                        <Eye size={16} />
                      </IconButton>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Pagination footer */}
          {totalCount > 0 && (
            <div className="px-4 py-2 flex items-center justify-between text-xs text-gray-600 border-t">
              <span>
                Showing {totalCount === 0 ? 0 : startIdx + 1}–{endIdx} of{" "}
                {totalCount}
              </span>
              <div className="flex items-center gap-2">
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
          )}
        </div>
      </div>

      {/* Record Payment Modal (persisted to Firestore) */}
      {showRecordModal && (
        <RecordPaymentModal
          invoice={{
            invoiceNo: "—",
            patient: patient.name,
            date: new Date().toISOString().slice(0, 10),
            items: [{ label: "—", amount: Math.max(0, outstanding) }],
            payments: [],
          }}
          outstanding={Math.max(0, outstanding)}
          onClose={() => setShowRecordModal(false)}
          onSave={handleRecordPayment}
        />
      )}

      {/* Send Payment Link Modal */}
      {showSendLink && (
        <SendPaymentLinkModal
          key={patient.id}
          patient={{
            id: patient.id,
            name: patient.name,
            phone: patient.phone,
            email: patient.email,
          }}
          invoices={invoiceOptions}
          defaultInvoiceId="INV-AUTO"
          amountInRupees={Math.max(1, Number(outstanding) || 1)}
          onClose={() => setShowSendLink(false)}
          onSendSuccess={() => {
            setShowSendLink(false);
            load();
          }}
        />
      )}
    </Tooltip.TooltipProvider>
  );
}
