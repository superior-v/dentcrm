// SendMail.jsx - Updated with reply checking and CSV export

import { useEffect, useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Eye,
  Filter,
  Download,
  Plus,
  ChevronRight,
  ChevronDown,
  RefreshCw,
} from "lucide-react";
import { db } from "../firebase";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  getCountFromServer,
  where,
  doc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import SendMailModal from "./SendMailModal";

export default function SendMail({ patientId, patient }) {
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [openComposer, setOpenComposer] = useState(false);
  const [openRowId, setOpenRowId] = useState(null);
  const [checkingReplies, setCheckingReplies] = useState(false);

  useEffect(() => {
    if (!patientId) return;

    const ref = collection(db, "patients", patientId, "lab_mails");
    const qy = query(ref, orderBy("sentAt", "desc"));

    const unsub = onSnapshot(
      qy,
      async (qs) => {
        const arr = await Promise.all(
          qs.docs.map(async (d) => {
            const data = d.data();

            const sentDate =
              data?.sentAt?.toDate?.() ??
              (data?.sentAt ? new Date(data.sentAt) : null);

            // Count inbound replies
            let replies = 0;
            try {
              const inboundCnt = await getCountFromServer(
                query(
                  collection(
                    db,
                    "patients",
                    patientId,
                    "lab_mails",
                    d.id,
                    "thread"
                  ),
                  where("direction", "==", "inbound")
                )
              );
              replies = inboundCnt.data().count || 0;
            } catch {}

            const anyInbound =
              replies > 0 || Boolean(data?.lastInboundAt || data?.hasInbound);

            const status =
              (data.status === "stored" && "Pending") ||
              (data.status === "sent" && (anyInbound ? "Replied" : "Sent")) ||
              (data.status === "replied" && "Replied") ||
              (data.status === "failed" && "Failed") ||
              data.status ||
              "";

            return {
              id: d.id,
              subject: data.subject || "",
              lab: data.to || "",
              filesCount: Array.isArray(data.attachments)
                ? data.attachments.length
                : 0,
              sentAt: sentDate,
              status,
              repliesCount: replies,
            };
          })
        );
        setRows(arr);
      },
      (e) => console.error("lab_mails listener failed:", e)
    );

    return () => unsub();
  }, [patientId]);

  const filtered = useMemo(() => {
    if (statusFilter === "All Status") return rows;
    return rows.filter(
      (r) => (r.status || "").toLowerCase() === statusFilter.toLowerCase()
    );
  }, [rows, statusFilter]);

  // Manual check for inbound replies
  // In your SendMail.jsx, update the checkForReplies function:

  const checkForReplies = async () => {
    if (checkingReplies) return;

    setCheckingReplies(true);
    try {
      const endpoint =
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/processInboundMailManual";
      console.log("Calling endpoint:", endpoint);

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const result = await response.json();
      console.log("Reply check result:", JSON.stringify(result, null, 2)); // Better logging

      // Show user feedback
      if (result.ok) {
        console.log(`✅ Processed ${result.processedCount} messages`);
        if (result.processedCount > 0) {
          // Optionally show a toast or alert
          alert(`Found and processed ${result.processedCount} new replies!`);
        }
      } else {
        console.error("❌ Reply check failed:", result.error);
      }
    } catch (error) {
      console.error("Error checking for replies:", error);
    } finally {
      setCheckingReplies(false);
    }
  };

  // CSV export
  function csvSafe(v) {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function exportCSV() {
    const list =
      statusFilter === "All Status"
        ? rows
        : rows.filter(
            (r) => (r.status || "").toLowerCase() === statusFilter.toLowerCase()
          );
    const header = ["Subject", "Lab", "Files", "Sent", "Status", "Replies"];
    const body = list.map((r) => [
      csvSafe(r.subject || ""),
      csvSafe(r.lab || ""),
      r.filesCount ?? 0,
      r.sentAt ? r.sentAt.toISOString() : "",
      r.status || "",
      r.repliesCount ?? 0,
    ]);
    const csv =
      [header, ...body].map((row) => row.join(",")).join("\r\n") + "\r\n";
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lab-communications.csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 150);
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-base font-semibold">Lab Communications</h2>
        <p className="text-sm text-gray-500">
          Send STL/files and track lab communications
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50 w-full sm:w-auto"
                title="Filter by status"
              >
                <Filter size={14} /> {statusFilter}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content
              className="rounded-md border bg-white p-1 shadow-md text-sm"
              align="start"
            >
              {["All Status", "Replied", "Sent", "Pending", "Failed"].map(
                (s) => (
                  <DropdownMenu.Item
                    key={s}
                    onSelect={() => setStatusFilter(s)}
                    className="px-3 py-1.5 rounded hover:bg-gray-100 cursor-pointer"
                  >
                    {s}
                  </DropdownMenu.Item>
                )
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Root>

          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50 w-full sm:w-auto"
            title="Export CSV"
          >
            <Download size={14} /> Export
          </button>

          <button
            type="button"
            onClick={checkForReplies}
            disabled={checkingReplies}
            className="inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50 w-full sm:w-auto disabled:opacity-50"
            title="Check for new email replies"
          >
            <RefreshCw
              size={14}
              className={checkingReplies ? "animate-spin" : ""}
            />
            {checkingReplies ? "Checking..." : "Check Replies"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOpenComposer(true)}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-black px-3 py-2 text-sm text-white hover:opacity-90 w-full sm:w-auto"
        >
          <Plus size={14} /> Send Mail
        </button>
      </div>

      {/* Rows */}
      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="hidden md:grid grid-cols-[24px_minmax(220px,1.2fr)_minmax(160px,1fr)_80px_180px_120px_80px] px-5 py-2 text-[12px] text-gray-500 border-b bg-gray-50">
          <div />
          <div>Subject</div>
          <div>Lab</div>
          <div className="-ml-7">Files</div>
          <div>Sent</div>
          <div>Status</div>
          <div>Actions</div>
        </div>

        <ul className="divide-y">
          {filtered.length === 0 ? (
            <li className="px-5 py-6 text-center text-sm text-gray-500">
              {rows.length === 0
                ? "No lab communications yet."
                : "No entries for the selected status."}
            </li>
          ) : (
            filtered.map((r) => (
              <ThreadRow
                key={r.id}
                row={r}
                patientId={patientId}
                expanded={openRowId === r.id}
                onToggle={() => setOpenRowId(openRowId === r.id ? null : r.id)}
              />
            ))
          )}
        </ul>
      </div>

      {/* Composer */}
      <Dialog.Root open={openComposer} onOpenChange={setOpenComposer}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9998]" />
        </Dialog.Portal>
        <Dialog.Content
          className="fixed z-[9999] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[94vw] max-w-2xl rounded-xl sm:rounded-2xl bg-transparent focus:outline-none"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <SendMailModal
            patientId={patientId}
            patient={patient}
            onClose={() => setOpenComposer(false)}
          />
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}

function StatusPill({ value }) {
  const v = (value || "").toLowerCase();
  const cls =
    v === "replied"
      ? "bg-green-50 text-green-700 border-green-200"
      : v === "sent"
      ? "bg-gray-100 text-gray-700 border-gray-200"
      : v === "pending"
      ? "bg-yellow-50 text-yellow-700 border-yellow-200"
      : v === "failed"
      ? "bg-rose-50 text-rose-700 border-rose-200"
      : "bg-gray-50 text-gray-600 border-gray-200";
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-md text-[11px] border ${cls}`}
    >
      {value || "—"}
    </span>
  );
}

function ThreadRow({ row, patientId, expanded, onToggle }) {
  const [thread, setThread] = useState([]);

  useEffect(() => {
    if (!expanded) return;
    const ref = collection(
      db,
      "patients",
      patientId,
      "lab_mails",
      row.id,
      "thread"
    );
    const qy = query(ref, orderBy("at", "asc"));
    const unsub = onSnapshot(
      qy,
      (qs) => {
        const items = qs.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            direction: x.direction || "note",
            from: x.from || "",
            text: x.text || "",
            at: x.at?.toDate?.() ?? (x.at ? new Date(x.at) : null),
            attachments: Array.isArray(x.attachments) ? x.attachments : [],
          };
        });
        setThread(items);
      },
      (e) => console.error("thread listener failed:", e)
    );
    return () => unsub();
  }, [expanded, patientId, row.id]);

  useEffect(() => {
    if (!expanded || !thread.length) return;
    const inboundCount = thread.filter((m) => m.direction === "inbound").length;

    const parentRef = doc(db, "patients", patientId, "lab_mails", row.id);
    updateDoc(parentRef, {
      seenRepliesCount: inboundCount,
      lastSeenAt: serverTimestamp(),
      ...(inboundCount > 0 ? { inboundSeen: true } : {}),
    }).catch((e) => console.error("mark seen failed:", e));
  }, [expanded, thread, patientId, row.id]);

  return (
    <li className="px-3 sm:px-5">
      {/* Desktop row */}
      <div className="hidden md:grid grid-cols-[24px_minmax(220px,1.2fr)_minmax(160px,1fr)_80px_180px_120px_80px] items-center gap-2 py-3">
        <button
          className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100"
          onClick={onToggle}
        >
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <div className="truncate">
          <span className="truncate">{row.subject || "—"}</span>
          {row.repliesCount > 0 && (
            <span className="ml-2 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">
              {row.repliesCount} replies
            </span>
          )}
        </div>
        <div className="truncate text-gray-700 break-words">
          {row.lab || "—"}
        </div>
        <div className="text-gray-700">{row.filesCount ?? 0}</div>
        <div className="text-gray-700">
          {row.sentAt ? row.sentAt.toLocaleString() : "—"}
        </div>
        <div>
          <StatusPill value={row.status} />
        </div>
        <div className="flex items-center gap-2">
          <button
            className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100"
            onClick={onToggle}
            title="View"
          >
            <Eye size={16} />
          </button>
        </div>
      </div>

      {/* Mobile card */}
      <div className="md:hidden">
        <button
          className="w-full text-left py-3"
          onClick={onToggle}
          aria-label="Toggle thread"
        >
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 shrink-0 grid place-items-center rounded border border-gray-200">
              {expanded ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="font-medium text-gray-900 truncate">
                  {row.subject || "—"}
                </div>
                {row.repliesCount > 0 && (
                  <span className="shrink-0 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-700">
                    {row.repliesCount} replies
                  </span>
                )}
              </div>

              <div className="mt-0.5 text-[12px] text-gray-600 break-words">
                {row.lab || "—"}
              </div>

              <div className="mt-1 text-[12px] text-gray-500 flex flex-wrap gap-x-2 gap-y-1">
                <span>Files: {row.filesCount ?? 0}</span>
                <span className="hidden sm:inline">•</span>
                <span>{row.sentAt ? row.sentAt.toLocaleString() : "—"}</span>
              </div>
            </div>

            <div className="shrink-0">
              <StatusPill value={row.status} />
            </div>
          </div>
        </button>
      </div>

      {/* Thread */}
      {expanded && (
        <div className="mb-3 ml-0 md:ml-10 rounded-lg border bg-white">
          {thread.length === 0 ? (
            <div className="px-4 py-4 text-sm text-gray-500">
              No messages in thread yet.
            </div>
          ) : (
            <ul className="px-4 py-3 space-y-3">
              {thread.map((m) => (
                <li key={m.id} className="text-sm">
                  <div
                    className={`border-l-4 pl-3 break-words ${
                      m.direction === "inbound"
                        ? "border-green-500"
                        : m.direction === "outbound"
                        ? "border-gray-400"
                        : "border-blue-400"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-medium ${
                          m.direction === "inbound"
                            ? "text-green-700"
                            : "text-gray-800"
                        }`}
                      >
                        {m.from || (m.direction === "inbound" ? "Lab" : "You")}
                      </span>
                      <span className="text-[12px] text-gray-500">
                        {m.at ? m.at.toLocaleString() : ""}
                      </span>
                    </div>
                    <div className="mt-1 whitespace-pre-wrap text-gray-800">
                      {m.text}
                    </div>
                    {m.attachments?.length ? (
                      <div className="mt-1 text-[12px] text-gray-600 flex flex-wrap gap-3">
                        {m.attachments.map((a, i) => (
                          <a
                            key={i}
                            href={a.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline break-all"
                          >
                            {a.name || "attachment"}
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
