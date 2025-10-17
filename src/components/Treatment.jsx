import { useState, useEffect, useMemo } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Eye,
  Download,
  Trash2,
  CreditCard,
  Send,
  ChevronLeft,
  ChevronRight,
  Edit2,
} from "lucide-react";

// Firestore
import { db } from "../firebase";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";

// PDF
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import RecordPaymentModal from "./RecordPaymentModal";
import SendPaymentLinkModal from "./SendPaymentLinkModal";
import EditVisitModal from "./EditVisitModal";

export default function Treatment({
  patientId,
  patient,
  visits: propVisits = [],
  onAddVisit,
}) {
  const [visits, setVisits] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showSendLink, setShowSendLink] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  const [clinic, setClinic] = useState(null);
  const [logoDataUrl, setLogoDataUrl] = useState(null);

  const PAGE_SIZE = 6;
  const [page, setPage] = useState(1);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editVisit, setEditVisit] = useState(null);

  const pid = useMemo(
    () => patientId || patient?.id || "",
    [patientId, patient?.id]
  );

  useEffect(() => {
    setVisits(propVisits);
    setPage(1);
    setSelected(propVisits[0] || null);
  }, [propVisits]);

  const total = visits.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalPages]);

  const pageVisits = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return visits.slice(start, start + PAGE_SIZE);
  }, [visits, safePage]);

  const rangeStart = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, total);

  useEffect(() => {
    if (!pageVisits.length) {
      setSelected(null);
      return;
    }
    if (!selected || !pageVisits.some((v) => v.id === selected.id)) {
      setSelected(pageVisits[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageVisits]);

  const shortId = (id) => (id ? id.slice(0, 8) + "…" : "");
  const treatmentsSummary = (items) =>
    items && items.length
      ? items.map((it) => `${it.label} ₹${it.amount}`).join(", ")
      : "—";

  const subtotal = (visit) =>
    visit?.items
      ? visit.items.reduce((s, it) => s + (Number(it?.amount) || 0), 0)
      : 0;
  const paidTotal = (payments) =>
    payments ? payments.reduce((s, p) => s + (Number(p?.amount) || 0), 0) : 0;
  const totalAmt = (visit) => subtotal(visit) - (visit?.discount || 0);
  const outstanding = (visit) => totalAmt(visit) - paidTotal(visit?.payments);

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDoc(doc(db, "settings", "clinic"));
        if (!snap.exists()) return;
        const c = snap.data() || {};
        setClinic(c);

        if (c.logoData && typeof c.logoData === "string") {
          setLogoDataUrl(c.logoData);
          return;
        }

        if (c.logoUrl && typeof c.logoUrl === "string") {
          const dataUrl = await loadImageAsDataURL(c.logoUrl);
          if (dataUrl) setLogoDataUrl(dataUrl);
        }
      } catch {
        // silent
      }
    })();
  }, []);

  async function loadImageAsDataURL(url) {
    try {
      const res = await fetch(url, { mode: "cors" });
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  const deleteVisit = async (id) => {
    setErrMsg("");
    const prev = visits;
    const next = prev.filter((v) => v.id !== id);
    setVisits(next);
    if (selected?.id === id) setSelected(null);

    try {
      if (!pid) throw new Error("Missing patientId.");

      const subRef = doc(db, "patients", pid, "visits", id);
      const subSnap = await getDoc(subRef);
      if (subSnap.exists()) {
        await deleteDoc(subRef);
        return;
      }

      const patientRef = doc(db, "patients", pid);
      const patientSnap = await getDoc(patientRef);
      if (!patientSnap.exists()) throw new Error("Patient not found.");

      const cur = patientSnap.data().visits || [];
      const persisted = cur.filter((v) => v.id !== id);
      await updateDoc(patientRef, { visits: persisted });
    } catch (e) {
      setVisits((_) => prev);
      setSelected((s) => (s?.id === id ? null : s));
      setErrMsg(e?.message || String(e));
      alert("Delete failed: " + (e?.message || e));
    }
  };

  const handleEditVisit = (visit) => {
    setEditVisit(visit);
    setShowEditModal(true);
  };

  const saveVisitEdits = async (updatedVisit) => {
    setErrMsg("");
    const prev = visits;
    const next = visits.map((v) =>
      v.id === updatedVisit.id ? updatedVisit : v
    );
    setVisits(next);
    setSelected(updatedVisit);

    try {
      if (!pid) throw new Error("Missing patientId.");

      const subRef = doc(db, "patients", pid, "visits", updatedVisit.id);
      const subSnap = await getDoc(subRef);
      if (subSnap.exists()) {
        await updateDoc(subRef, updatedVisit);
        return;
      }

      const patientRef = doc(db, "patients", pid);
      const patientSnap = await getDoc(patientRef);
      if (!patientSnap.exists()) throw new Error("Patient not found.");

      const cur = patientSnap.data().visits || [];
      const persisted = cur.map((v) =>
        v.id === updatedVisit.id ? updatedVisit : v
      );
      await updateDoc(patientRef, { visits: persisted });
    } catch (e) {
      setVisits((_) => prev);
      setErrMsg(e?.message || String(e));
      alert("Edit failed: " + (e?.message || e));
    }
  };

  const downloadPDF = async (visit) => {
    if (!visit) return;

    const money = (n) => `Rs ${Number(n || 0).toLocaleString("en-IN")}`;
    const paid = paidTotal(visit.payments || []);
    const dues = Math.max(0, totalAmt(visit) - paid);

    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const margin = 48;
    let y = margin;

    const name = clinic?.clinicName || "Jaya Dental Clinic";
    const address = clinic?.address || "";
    const phone = clinic?.phone || "";
    const email = clinic?.email || "";
    const regNo = clinic?.registrationNumber || "";
    const gstNo = clinic?.gstNumber || "";

    const logoW = 56;
    const logoH = 56;

    if (logoDataUrl) {
      try {
        const imgKind = /^data:image\/jpeg/i.test(logoDataUrl) ? "JPEG" : "PNG";
        pdf.addImage(
          logoDataUrl,
          imgKind,
          margin,
          y,
          logoW,
          logoH,
          undefined,
          "FAST"
        );
      } catch {
        // ignore bad image
      }
    }

    const textX = logoDataUrl ? margin + logoW + 12 : margin;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text(String(name), textX, y + 18);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);

    const lines = [];
    if (address) lines.push(address);
    if (phone || email)
      lines.push([phone, email].filter(Boolean).join("  •  "));
    if (regNo || gstNo)
      lines.push(
        [regNo ? `Reg: ${regNo}` : "", gstNo ? `GST: ${gstNo}` : ""]
          .filter(Boolean)
          .join("  •  ")
      );

    let headerBlockH = 20;
    if (lines.length) {
      const wrapped = lines
        .map((t) => pdf.splitTextToSize(t, pageW - textX - margin))
        .flat();
      wrapped.forEach((ln, i) => {
        pdf.text(ln, textX, y + 38 + i * 14);
      });
      headerBlockH = Math.max(logoH, 38 + (wrapped.length - 1) * 14);
    }

    y += headerBlockH + 12;

    pdf.setDrawColor(200);
    pdf.line(margin, y, pageW - margin, y);
    y += 14;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text("Invoice Details", margin, y);
    y += 10;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "helvetica", fontSize: 10, cellPadding: 6 },
      head: [["Field", "Value"]],
      body: [
        ["Visit ID", visit.id || "-"],
        ["Date", visit.date || "-"],
        ["Status", visit.status || "completed"],
        ["Patient", patient?.name || "Patient"],
        ["Phone", patient?.phone || "-"],
      ],
    });
    y = pdf.lastAutoTable.finalY + 16;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "courier", fontSize: 10, cellPadding: 6 },
      head: [["Line Items", "Amount"]],
      body: (visit.items || []).map((it) => [
        it?.label || "-",
        money(it?.amount),
      ]),
      columnStyles: { 1: { halign: "right" } },
    });
    y = pdf.lastAutoTable.finalY;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "plain",
      styles: { font: "courier", fontSize: 11, cellPadding: 4 },
      body: [
        ["Subtotal", money(subtotal(visit))],
        ["Discount", money(visit?.discount || 0)],
        [
          { content: "Total", styles: { fontStyle: "bold" } },
          money(totalAmt(visit)),
        ],
      ],
      columnStyles: {
        0: { cellWidth: (pageW - margin * 2) * 0.7 },
        1: { halign: "right" },
      },
    });
    y = pdf.lastAutoTable.finalY + 10;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [245, 245, 245], textColor: 60 },
      styles: { font: "courier", fontSize: 10, cellPadding: 6 },
      head: [["Method", "Reference", "Date", "Amount"]],
      body: (visit.payments || []).map((p) => [
        p?.method || "-",
        p?.ref || p?.id || "-",
        p?.date || visit.date || "-",
        money(p?.amount || 0),
      ]),
      columnStyles: { 3: { halign: "right" } },
    });
    y = pdf.lastAutoTable.finalY;

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: "plain",
      styles: { font: "courier", fontSize: 11, cellPadding: 4 },
      body: [
        ["Paid Total", money(paid)],
        [
          { content: "Outstanding", styles: { textColor: [200, 0, 0] } },
          {
            content: money(dues),
            styles: { textColor: [200, 0, 0], halign: "right" },
          },
        ],
      ],
      columnStyles: { 1: { halign: "right" } },
    });

    const nameSafe = `INV-${shortId(visit.id).replace(/[^\w.-]/g, "")}.pdf`;
    pdf.save(nameSafe);
  };

  return (
    <Tooltip.TooltipProvider>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LIST */}
        <div className="lg:col-span-2 space-y-4 order-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-gray-700 font-medium">
              Treatment History{" "}
              <span className="text-gray-400">{total} visits</span>
              {total > 0 && (
                <span className="text-gray-400 ml-2">
                  • Showing {rangeStart}–{rangeEnd}
                </span>
              )}
            </div>
            <button
              className="bg-black text-white px-4 py-2 rounded-lg font-semibold"
              onClick={onAddVisit}
            >
              + Add Visit
            </button>
          </div>

          {errMsg ? (
            <div className="text-xs text-rose-600">{errMsg}</div>
          ) : null}

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {/* TABLE HEADER (desktop only) */}
            <div className="hidden md:grid grid-cols-[100px_110px_1fr_110px_110px] px-5 py-2 text-[13px] text-gray-500 border-b bg-gray-50 font-semibold">
              <div>VISIT ID</div>
              <div>DATE</div>
              <div>TREATMENTS</div>
              <div>TOTAL</div>
              <div>ACTIONS</div>
            </div>

            <ul className="divide-y">
              {pageVisits.length === 0 ? (
                <li className="px-5 py-6 text-sm text-gray-500">
                  No visits to show.
                </li>
              ) : (
                pageVisits.map((v) => (
                  <li key={v.id} className="md:px-0">
                    <div
                      className={`block md:grid md:grid-cols-[100px_110px_1fr_110px_110px] items-start md:items-center gap-y-1 px-5 py-3 text-[15px] cursor-pointer hover:bg-gray-50 ${
                        selected?.id === v.id ? "bg-gray-50" : ""
                      }`}
                      onClick={() => setSelected(v)}
                    >
                      <div className="text-gray-800 font-mono">
                        <span className="md:hidden block text-[11px] text-gray-500">
                          Visit ID
                        </span>
                        <Tooltip.Root>
                          <Tooltip.Trigger asChild>
                            <span>{shortId(v.id)}</span>
                          </Tooltip.Trigger>
                          <Tooltip.Content className="rounded bg-black px-2 py-1 text-xs text-white shadow">
                            {v.id}
                          </Tooltip.Content>
                        </Tooltip.Root>
                      </div>

                      <div className="text-gray-700">
                        <span className="md:hidden block text-[11px] text-gray-500">
                          Date
                        </span>
                        {v.date}
                      </div>

                      <div className="truncate text-gray-800">
                        <span className="md:hidden block text-[11px] text-gray-500">
                          Treatments
                        </span>
                        {treatmentsSummary(v.items)}
                      </div>

                      <div className="text-gray-800 font-semibold">
                        <span className="md:hidden block text-[11px] text-gray-500">
                          Total
                        </span>
                        ₹{totalAmt(v)}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="md:hidden block text-[11px] text-gray-500 mr-2">
                          Actions
                        </span>
                        <IconButton label="View" onClick={() => setSelected(v)}>
                          <Eye size={16} />
                        </IconButton>
                        <IconButton
                          label="Download invoice"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await downloadPDF(v);
                          }}
                        >
                          <Download size={16} />
                        </IconButton>
                        <IconButton
                          label="Edit"
                          className="text-blue-600 hover:bg-blue-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditVisit(v);
                          }}
                        >
                          <Edit2 size={16} />
                        </IconButton>
                        <IconButton
                          label="Delete"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteVisit(v.id);
                          }}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>

            {total > 0 && (
              <div className="px-4 py-2 flex items-center justify-between sm:justify-end gap-2 text-xs text-gray-600 border-t">
                <span className="hidden sm:block">
                  Showing {rangeStart}–{rangeEnd} of {total}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                  >
                    <ChevronLeft size={14} />
                    Prev
                  </button>
                  <span className="inline-flex items-center justify-center min-w-[2rem] h-7 rounded border border-gray-200 bg-white">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 h-7 hover:bg-gray-50 disabled:opacity-50"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                  >
                    Next
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DETAILS SIDEBAR */}
        <aside className="bg-white rounded-xl border border-gray-200 order-2">
          <header className="px-5 py-3 border-b flex items-center justify-between">
            <h3 className="text-sm font-semibold">Invoice Details</h3>
            {selected && (
              <button
                type="button"
                className="ml-2 p-2 rounded hover:bg-blue-50"
                title="Edit Visit"
                onClick={() => handleEditVisit(selected)}
              >
                <Edit2 size={18} />
              </button>
            )}
          </header>

          {!selected ? (
            <div className="p-6 h-56 text-sm text-gray-500 flex items-center justify-center">
              Select a visit to view details
            </div>
          ) : (
            <div className="p-4 space-y-4 text-sm">
              {/* meta info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                <Meta label="Visit ID" value={shortId(selected.id)} />
                <Meta label="Date" value={selected.date} />
              </div>

              {/* line items */}
              <div className="border rounded-lg overflow-hidden">
                <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
                  Line Items
                </div>
                <ul>
                  {selected.items?.map((it, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between px-3 py-1.5 border-b last:border-b-0"
                    >
                      <span>{it.label}</span>
                      <span>₹{it.amount}</span>
                    </li>
                  ))}
                  <li className="flex justify-between px-3 py-1.5">
                    <span className="text-gray-700">Subtotal</span>
                    <span>₹{subtotal(selected)}</span>
                  </li>
                  <li className="flex justify-between px-3 py-1.5">
                    <span className="text-gray-700">Discount</span>
                    <span>₹{selected.discount || 0}</span>
                  </li>
                  <li className="flex justify-between px-3 py-2 bg-gray-50 font-medium">
                    <span>Total</span>
                    <span>₹{totalAmt(selected)}</span>
                  </li>
                </ul>
              </div>

              {/* payments */}
              <div className="border rounded-lg overflow-hidden">
                <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
                  Payments
                </div>

                {(selected.payments || []).map((p, i) => (
                  <div key={i} className="px-3 py-2 border-b text-[13px]">
                    <div className="grid grid-cols-[1fr_auto] sm:grid-cols-4 sm:items-center gap-x-2 gap-y-1 min-w-0">
                      <div className="font-medium">{p.method}</div>
                      <div className="text-right font-medium sm:col-start-4">
                        ₹{p.amount}
                      </div>
                      <div className="col-span-2 sm:hidden text-xs text-gray-500 truncate">
                        <span className="truncate">{p.ref}</span>
                        {p.date ? <span> • {p.date}</span> : null}
                      </div>
                      <div className="hidden sm:block truncate min-w-0">
                        {p.ref}
                      </div>
                      <div className="hidden sm:block">{p.date}</div>
                    </div>
                  </div>
                ))}

                <div className="grid grid-cols-[1fr_auto] sm:grid-cols-4 px-3 py-1.5 bg-gray-50">
                  <div className="text-gray-700">Paid Total</div>
                  <div className="text-right text-green-700 sm:col-start-4">
                    ₹{paidTotal(selected.payments)}
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_auto] sm:grid-cols-4 px-3 py-1.5">
                  <div className="text-gray-700">Outstanding</div>
                  <div className="text-right text-rose-600 sm:col-start-4">
                    ₹{outstanding(selected)}
                  </div>
                </div>
              </div>

              {/* ACTIONS */}
              <div className="border rounded-lg overflow-hidden">
                <div className="px-3 py-1.5 text-[12px] bg-gray-50 border-b text-gray-500">
                  Actions
                </div>
                <div className="p-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                    onClick={async () => await downloadPDF(selected)}
                  >
                    <Download size={16} /> Download PDF
                  </button>

                  <button
                    type="button"
                    disabled={outstanding(selected) <= 0}
                    className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-60"
                    onClick={() => setShowRecordModal(true)}
                  >
                    <CreditCard size={16} /> Record Payment
                  </button>

                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
                    onClick={() => setShowSendLink(true)}
                  >
                    <Send size={16} /> Send Payment Link
                  </button>
                  {/* Removed Edit Visit button from actions */}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* MODALS */}
      {showRecordModal && (
        <RecordPaymentModal
          invoice={{
            invoiceNo: selected?.id,
            patient: patient?.name || "Demo Patient",
            date: selected?.date,
            items: selected?.items || [],
            payments: selected?.payments || [],
          }}
          outstanding={outstanding(selected)}
          onClose={() => setShowRecordModal(false)}
          onSave={async (data) => {
            // Generate a payment reference
            const ref = `PAY-${Math.random()
              .toString(36)
              .substr(2, 6)
              .toUpperCase()}`;
            const paymentWithRef = { ...data, ref };

            const updatedVisit = {
              ...selected,
              payments: [...(selected.payments || []), paymentWithRef],
            };
            await saveVisitEdits(updatedVisit);
            setShowRecordModal(false);
          }}
        />
      )}

      {showSendLink && (
        <SendPaymentLinkModal
          patient={patient}
          invoices={[{ id: selected?.id, label: selected?.id }]}
          defaultInvoiceId={selected?.id}
          amountInRupees={outstanding(selected)}
          onClose={() => setShowSendLink(false)}
          onSendSuccess={(res) => {
            console.log("Link sent:", res);
            setShowSendLink(false);
          }}
        />
      )}

      {showEditModal && (
        <EditVisitModal
          visit={editVisit}
          onClose={() => setShowEditModal(false)}
          onSave={async (updated) => {
            await saveVisitEdits(updated);
            setShowEditModal(false);
          }}
        />
      )}
    </Tooltip.TooltipProvider>
  );
}

function IconButton({ label, children, className = "", ...props }) {
  return (
    <Tooltip.Root delayDuration={150}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className={`h-9 w-9 grid place-items-center rounded hover:bg-gray-100 text-gray-700 ${className}`}
          aria-label={label}
          {...props}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Content className="rounded bg-black px-2 py-1 text-xs text-white shadow">
        {label}
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

function StatusBadge({ status }) {
  const type = (status || "").toLowerCase();
  const map =
    type === "completed"
      ? "bg-green-50 text-green-700 border-green-200"
      : type === "partial"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : "bg-gray-100 text-gray-700 border-gray-200";
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] border ${map}`}
    >
      {status || "Unknown"}
    </span>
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
