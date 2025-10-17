// src/pages/PatientsConsent.jsx
import { useNavigate } from "react-router-dom";
import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import PatientTable from "../components/PatientsTable";
import PatientFormModal from "../components/PatientFormModal";
import Sidebar from "../components/Sidebar";
import { Menu } from "lucide-react";
import { db } from "../firebase";
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
  getCountFromServer,
  query,
  where,
} from "firebase/firestore";
import usePatientsPagination from "../lib/usePatientsPagination";

/* ---------- tiny UI helpers ---------- */
function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
        checked ? "bg-black" : "bg-gray-200"
      }`}
      aria-pressed={checked}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

/* ---------- Confirm Delete Modal ---------- */
function ConfirmDeleteModal({ open, patient, onCancel, onConfirm }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3"
      onClick={onCancel}
    >
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative w-[92vw] max-w-md rounded-xl bg-white shadow-xl border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b">
          <h3 className="text-base font-semibold">Delete patient</h3>
        </div>
        <div className="px-5 py-4 text-sm text-gray-700">
          Are you sure you want to delete{" "}
          <span className="font-medium">{patient?.name}</span>? This action
          cannot be undone.
        </div>
        <div className="px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-md border hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 rounded-md bg-rose-600 text-white hover:bg-rose-700"
          >
            Delete
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ---------- anchored popover rendered to <body> ---------- */
function FiltersCard({ open, onClose, values, setValues, onApply, anchorRef }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const place = () => {
    const isMobile = window.innerWidth < 768;
    if (isMobile) return;
    if (!anchorRef?.current || !panelRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    const w = panelRef.current.offsetWidth || 320;
    const margin = 8;
    const left = Math.max(
      margin,
      Math.min(r.left, window.innerWidth - w - margin)
    );
    const top = r.bottom + margin;
    setPos({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    place();
    const handler = () => place();
    window.addEventListener("resize", handler);
    window.addEventListener("scroll", handler, true);
    return () => {
      window.removeEventListener("resize", handler);
      window.removeEventListener("scroll", handler, true);
    };
  }, [open]);

  if (!open) return null;
  const isMobile = window.innerWidth < 768;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/0 md:bg-transparent"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={`fixed z-[61] rounded-xl border bg-white shadow-lg overflow-hidden ${
          isMobile ? "left-2 right-2 bottom-2" : ""
        }`}
        style={isMobile ? undefined : { top: pos.top, left: pos.left }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <div className="font-semibold text-sm">Filters</div>
          <div className="flex gap-2">
            <button
              className="rounded-md border px-3 h-8 text-sm hover:bg-gray-50"
              onClick={() =>
                setValues({ balanceDue: false, visitedThisMonth: false })
              }
            >
              Clear
            </button>
            <button
              className="rounded-md border px-3 h-8 text-sm hover:bg-gray-50"
              onClick={() => {
                onApply();
                onClose();
              }}
            >
              Apply
            </button>
          </div>
        </div>
        <div className="border-t" />
        <div className="p-3 space-y-3 text-sm min-w-[280px]">
          <div className="flex items-center justify-between">
            <div>Only with balance due</div>
            <Toggle
              checked={values.balanceDue}
              onChange={(v) => setValues((p) => ({ ...p, balanceDue: v }))}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>Visited this month</div>
            <Toggle
              checked={values.visitedThisMonth}
              onChange={(v) =>
                setValues((p) => ({ ...p, visitedThisMonth: v }))
              }
            />
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

/* ---------- helpers to compute visit totals ---------- */
function visitTotal(v) {
  if (Number.isFinite(Number(v.total))) return Number(v.total) || 0;
  const line = Array.isArray(v.items)
    ? v.items.reduce(
        (s, it) => s + (Number(it.amount ?? it.price ?? 0) || 0),
        0
      )
    : 0;
  const tax = Number(v.tax ?? v.taxAmount ?? 0) || 0;
  const discount = Number(v.discount ?? v.discountAmount ?? 0) || 0;
  return Math.max(0, line + tax - discount);
}

export default function PatientsConsent() {
  const navigate = useNavigate();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showNav, setShowNav] = useState(false);

  // SERVER-SIDE PAGINATION
  const {
    rows: pageRows,
    loading,
    page,
    pageSize,
    total,
    totalPages,
    hasNext,
    hasPrev,
    next,
    prev,
    refresh,
  } = usePatientsPagination(db, 10, "name");

  // delete confirm
  const [pendingDelete, setPendingDelete] = useState(null);

  // search + filters UI
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersBtnRef = useRef(null);

  const [filtersDraft, setFiltersDraft] = useState({
    balanceDue: false,
    visitedThisMonth: false,
  });
  const [filters, setFilters] = useState({
    balanceDue: false,
    visitedThisMonth: false,
  });

  // 🔔 Map of patientId -> UNREAD replies count (not totals)
  const [unreadCounts, setUnreadCounts] = useState({});

  // Map of patientId -> computed balance (visits total - payments)
  const [balances, setBalances] = useState({});

  // Compute unread counts for patients on the current page
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ids = pageRows.map((p) => p.id).filter(Boolean);
      const out = {};
      await Promise.all(
        ids.map(async (pid) => {
          try {
            const mailsSnap = await getDocs(
              collection(db, "patients", pid, "lab_mails")
            );
            let sumUnread = 0;

            await Promise.all(
              mailsSnap.docs.map(async (md) => {
                const mailData = md.data() || {};
                const seen = Number(mailData.seenRepliesCount || 0) || 0;

                // Count inbound messages in this thread
                let inbound = 0;
                try {
                  const cnt = await getCountFromServer(
                    query(
                      collection(
                        db,
                        "patients",
                        pid,
                        "lab_mails",
                        md.id,
                        "thread"
                      ),
                      where("direction", "==", "inbound")
                    )
                  );
                  inbound = cnt.data().count || 0;
                } catch {
                  inbound = 0;
                }

                const unread = Math.max(0, inbound - seen);
                sumUnread += unread;
              })
            );

            out[pid] = sumUnread;
          } catch {
            out[pid] = 0;
          }
        })
      );
      if (!cancelled) setUnreadCounts(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [pageRows]);

  // Compute balances for the patients on the current page
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out = {};
      await Promise.all(
        pageRows.map(async (p) => {
          if (!p?.id) return;
          try {
            const vs = await getDocs(
              collection(db, "patients", p.id, "visits")
            );
            let billed = 0;
            let paid = 0;
            vs.docs.forEach((d) => {
              const v = d.data() || {};
              billed += visitTotal(v);
              if (Array.isArray(v.payments)) {
                paid += v.payments.reduce(
                  (s, pay) => s + (Number(pay.amount || 0) || 0),
                  0
                );
              }
            });
            const adhoc = await getDocs(
              collection(db, "patients", p.id, "payments")
            );
            adhoc.docs.forEach((d) => {
              const pay = d.data() || {};
              paid += Number(pay.amount || 0) || 0;
            });

            out[p.id] = Math.max(0, billed - paid);
          } catch {
            out[p.id] = Number(p.balance || 0) || 0;
          }
        })
      );
      if (!cancelled) setBalances(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [pageRows]);

  const handleAddPatient = async (patient) => {
    const docRef = await addDoc(collection(db, "patients"), patient);
    await refresh();
    setShowModal(false);
    // optional: navigate(`/patients/${docRef.id}`)
  };

  const handleSaveEdit = async (updatedFields) => {
    if (!editing?.id) return;
    const ref = doc(db, "patients", editing.id);
    await updateDoc(ref, updatedFields);
    await refresh();
    setEditing(null);
  };

  const requestDelete = (patient) => setPendingDelete(patient);

  const confirmDelete = async () => {
    const patient = pendingDelete;
    if (!patient?.id) return;
    await deleteDoc(doc(db, "patients", patient.id));
    await refresh();
    setPendingDelete(null);
  };

  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    navigate("/login");
  };

  // Merge computed balance onto the current page rows
  const pageWithBalance = useMemo(
    () =>
      pageRows.map((p) => ({
        ...p,
        balance:
          balances[p.id] !== undefined
            ? balances[p.id]
            : Number(p.balance || 0) || 0,
      })),
    [pageRows, balances]
  );

  const filteredPatients = useMemo(() => {
    let arr = pageWithBalance.slice();

    const q = search.trim().toLowerCase();
    if (q) {
      arr = arr.filter((p) => {
        const name = (p.name || "").toLowerCase();
        const phone = (p.phone || "").toLowerCase();
        const email = (p.email || "").toLowerCase();
        return name.includes(q) || phone.includes(q) || email.includes(q);
      });
    }

    if (filters.balanceDue) {
      arr = arr.filter((p) => Number(p.balance || 0) > 0);
    }

    if (filters.visitedThisMonth) {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const start = new Date(y, m, 1).getTime();
      const end = new Date(y, m + 1, 1).getTime() - 1;
      arr = arr.filter((p) => {
        const t = Date.parse(p.lastVisit || "");
        return Number.isFinite(t) && t >= start && t <= end;
      });
    }

    return arr;
  }, [pageWithBalance, search, filters]);

  const activeFiltersCount =
    (filters.balanceDue ? 1 : 0) + (filters.visitedThisMonth ? 1 : 0);

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar
        onLogout={handleLogout}
        open={showNav}
        onClose={() => setShowNav(false)}
        onNavigate={() => setShowNav(false)}
      />

      <div className="flex-1 flex flex-col md:ml-60 min-h-screen">
        {/* MOBILE top bar */}
        <div className="md:hidden sticky top-0 z-20 bg-white border-b">
          <div className="px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowNav(true)}
                className="p-2 -m-2 rounded-md hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-black/10"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />{" "}
              </button>
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-full bg-black text-white grid place-items-center text-[10px] font-semibold">
                  JDC
                </div>
                <div className="text-sm font-medium">Jaya Dental Clinic</div>
              </div>
            </div>
            <button
              onClick={() => setShowModal(true)}
              className="rounded-md bg-black text-white text-xs px-3 py-2"
            >
              + Add Patient
            </button>
          </div>
        </div>

        {/* DESKTOP header */}
        <header className="hidden md:block sticky top-0 z-10 border-b bg-white">
          <div className="flex items-center justify-between px-6 py-4">
            <h1 className="text-lg font-medium">Patients & Consent</h1>
            <div className="h-8 w-8 rounded-full bg-gray-800 text-white grid place-items-center text-xs">
              DR
            </div>
          </div>
        </header>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-6">
          <h1 className="md:hidden text-xl font-semibold mb-3">
            Patients & Consent
          </h1>

          {/* Mobile filters */}
          <div className="flex md:hidden flex-wrap items-center gap-2 mb-4">
            <input
              type="text"
              placeholder="Search patients..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 rounded-md border border-gray-300 px-3 text-sm flex-1 min-w-[120px] focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            <button
              ref={filtersBtnRef}
              className="relative h-9 rounded-md border border-gray-300 text-sm px-3"
              onClick={() => {
                setFiltersDraft(filters);
                setFiltersOpen(true);
              }}
            >
              Filters
              {activeFiltersCount > 0 && (
                <span className="ml-2 inline-flex items-center justify-center h-5 min-w-[20px] px-1 rounded-full bg-black text-white text-[10px]">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {/* Desktop filters */}
          <div className="hidden md:flex flex-wrap items-center gap-3 mb-4">
            <input
              type="text"
              placeholder="Search patients..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 rounded-md border border-gray-300 px-3 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 w-64"
            />
            <button
              ref={filtersBtnRef}
              className="relative h-9 rounded-md border border-gray-300 text-sm px-3"
              onClick={() => {
                setFiltersDraft(filters);
                setFiltersOpen(true);
              }}
            >
              Filters
              {activeFiltersCount > 0 && (
                <span className="ml-2 inline-flex items-center justify-center h-5 min-w-[20px] px-1 rounded-full bg-black text-white text-[10px]">
                  {activeFiltersCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="ml-auto inline-flex items-center gap-1 rounded-md bg-black text-white text-sm px-3 py-2 hover:opacity-90"
            >
              + Add Patient
            </button>
          </div>

          {/* Popover */}
          <FiltersCard
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            values={filtersDraft}
            setValues={setFiltersDraft}
            onApply={() => setFilters(filtersDraft)}
            anchorRef={filtersBtnRef}
          />

          {/* Patients list — pass UNREAD map */}
          <PatientTable
            loading={loading}
            patients={filteredPatients}
            unreadCounts={unreadCounts}
            onView={(p) => navigate(`/patients/${p.id}`)}
            onEdit={(p) => setEditing(p)}
            onDelete={requestDelete}
          />

          {/* Footer / pagination */}
          <div className="hidden md:flex items-center justify-between mt-4 text-xs text-gray-600">
            <span>
              {total === 0
                ? "0 results"
                : `Showing ${rangeStart}–${rangeEnd} of ${total} results`}
            </span>

            <div className="flex items-center gap-2">
              <button
                className="px-2 py-1 border rounded hover:bg-gray-50 disabled:opacity-50"
                onClick={prev}
                disabled={!hasPrev || loading}
              >
                Previous
              </button>
              <span className="px-2 py-1 border rounded bg-white">
                Page {page} / {totalPages}
              </span>
              <button
                className="px-2 py-1 border rounded hover:bg-gray-50 disabled:opacity-50"
                onClick={next}
                disabled={!hasNext || loading}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Patient modal */}
      {showModal && (
        <PatientFormModal
          onClose={() => setShowModal(false)}
          onSave={handleAddPatient}
        />
      )}

      {/* Edit Patient modal */}
      {editing && (
        <PatientFormModal
          initial={editing}
          mode="edit"
          onClose={() => setEditing(null)}
          onSave={handleSaveEdit}
        />
      )}

      {/* Delete confirm modal */}
      <ConfirmDeleteModal
        open={!!pendingDelete}
        patient={pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
