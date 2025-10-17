import { useEffect, useMemo, useRef, useState } from "react";
import { db, storage } from "../firebase";
import {
  collection,
  addDoc,
  serverTimestamp,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { ref as sref, uploadBytes, getDownloadURL } from "firebase/storage";
import { Send, Paperclip, Trash2, X } from "lucide-react";

const MAIL_ENDPOINT =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_MAIL_ENDPOINT) ||
  "";

function isEmail(v = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

export default function SendMailModal({ patientId, patient, onClose }) {
  const inputRef = useRef(null);

  const [to, setTo] = useState("");
  const [subject, setSubject] = useState(
    `3D Printing Request - ${patient?.name || "Patient Name"}`
  );
  const [message, setMessage] = useState(
    "Please find attached STL files for 3D printing..."
  );
  const [files, setFiles] = useState([]); // File[]
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [labs, setLabs] = useState([]); // [{id, name, email}]
  const [showSug, setShowSug] = useState(false);

  useEffect(() => {
    const q = query(collection(db, "labs"), orderBy("name"));
    const unsub = onSnapshot(q, (snap) => {
      setLabs(snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })));
    });
    return unsub;
  }, []);

  const filteredLabs = useMemo(() => {
    const q = to.trim().toLowerCase();
    if (!q) return labs.slice(0, 8);
    return labs
      .filter((l) => {
        const nm = String(l.name || "").toLowerCase();
        const em = String(l.email || "").toLowerCase();
        return nm.includes(q) || em.includes(q);
      })
      .slice(0, 8);
  }, [labs, to]);

  // Make attachments optional
  const canSend = useMemo(
    () =>
      isEmail(to) &&
      subject.trim() &&
      message.trim() &&
      !!patientId &&
      !sending,
    [to, subject, message, patientId, sending]
  );

  const onPickFiles = (e) => {
    const chosen = Array.from(e.target.files || []);
    if (!chosen.length) return;
    const onlyStl = chosen.filter((f) => /\.stl$/i.test(f.name));
    if (onlyStl.length !== chosen.length) {
      setError("Only .stl files are allowed.");
    } else {
      setError("");
    }
    setFiles((prev) => [...prev, ...onlyStl]);
    e.target.value = "";
  };

  const removeFile = (idx) => setFiles((p) => p.filter((_, i) => i !== idx));

  const reset = () => {
    setTo("");
    setSubject(`3D Printing Request - ${patient?.name || "Patient Name"}`);
    setMessage("Please find attached STL files for 3D printing...");
    setFiles([]);
    setError("");
    setSuccess("");
  };

  async function handleSend() {
    if (!canSend) return;
    setSending(true);
    setError("");
    setSuccess("");

    try {
      const mailRef = doc(collection(db, "patients", patientId, "lab_mails"));
      const threadToken = mailRef.id;

      // Upload attachments to Storage (if any)
      const uploaded = [];
      for (const f of files) {
        const path = `lab-mails/${patientId}/${Date.now()}_${f.name}`;
        const r = sref(storage, path);
        await uploadBytes(r, f, { contentType: "model/stl" });
        const url = await getDownloadURL(r);
        uploaded.push({
          name: f.name,
          size: f.size,
          url,
          path,
          contentType: "model/stl",
        });
      }

      await setDoc(mailRef, {
        to,
        subject,
        message,
        attachments: uploaded,
        status: "stored",
        sentAt: serverTimestamp(),
        hasInbound: false,
        repliesCount: 0,
        lastInboundAt: null,
      });

      await addDoc(
        collection(
          db,
          "patients",
          patientId,
          "lab_mails",
          mailRef.id,
          "thread"
        ),
        {
          direction: "outbound",
          from: "you@clinic",
          to,
          text: message,
          attachments: uploaded.map(({ name, url }) => ({ name, url })),
          at: serverTimestamp(),
        }
      );

      await setDoc(doc(db, "mail_threads", threadToken), {
        patientId,
        mailId: mailRef.id,
        to,
        createdAt: serverTimestamp(),
      });

      if (MAIL_ENDPOINT) {
        try {
          const resp = await fetch(MAIL_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to,
              subject,
              text: message,
              attachments: uploaded,
              threadToken,
              patientId,
            }),
          });

          const statusOk = resp.ok;
          const bodyText = await resp.text();
          let declaredOk = statusOk;

          if (bodyText) {
            try {
              const data = JSON.parse(bodyText);
              if (data?.ok === false) declaredOk = false;
              if (data?.ok === true) declaredOk = true;
              if (data?.messageId) declaredOk = true;
            } catch {}
          }

          if (!declaredOk) {
            console.warn(
              "[SendMail] Backend responded non-OK; keeping optimistic 'sent'.",
              { status: resp.status, body: bodyText }
            );
          } else {
            await updateDoc(mailRef, { status: "sent" });
          }
        } catch (e) {
          console.warn(
            "[SendMail] Backend fetch failed; keeping optimistic 'sent'.",
            e
          );
        }
      }

      setSuccess("Mail queued successfully.");
      setTimeout(() => {
        reset();
        onClose?.();
      }, 700);
    } catch (e) {
      console.error(e);
      setError("Failed to send mail. Check console and configuration.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="w-full">
      <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-200 max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b sticky top-0 bg-white z-10">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Send STL Files to Lab</h3>
            <button
              type="button"
              className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-gray-600"
              onClick={() => {
                reset();
                onClose?.();
              }}
              title="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              {success}
            </div>
          )}

          <div className="relative">
            <label className="text-xs text-gray-600">Lab Email *</label>
            <input
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              onFocus={() => setShowSug(true)}
              onBlur={() => setTimeout(() => setShowSug(false), 120)}
              placeholder="lab@example.com"
              className="mt-1 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />

            {showSug && filteredLabs.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow">
                <ul className="max-h-64 overflow-auto py-1">
                  {filteredLabs.map((l) => (
                    <li key={l.id}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setTo(l.email || "");
                          setShowSug(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-gray-50"
                        title={l.email}
                      >
                        <div className="text-sm font-medium text-gray-800">
                          {l.name || "(Untitled Lab)"}
                        </div>
                        <div className="text-xs text-gray-600">{l.email}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs text-gray-600">Subject *</label>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="3D Printing Request - Patient Name"
              className="mt-1 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
          </div>

          <div>
            <label className="text-xs text-gray-600">Message *</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Please find attached STL files for 3D printing..."
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
            />
          </div>

          <div>
            <label className="text-xs text-gray-600">Attach STL Files</label>
            <div className="mt-1">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
              >
                <Paperclip size={16} /> Choose STL Files
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".stl"
                multiple
                className="hidden"
                onChange={onPickFiles}
              />
            </div>

            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((f, idx) => (
                  <li
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="truncate pr-2">{f.name}</span>
                    <button
                      type="button"
                      className="text-rose-600 hover:bg-rose-50 rounded px-2 py-1"
                      onClick={() => removeFile(idx)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 border-t sticky bottom-0 bg-white z-10">
          <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              className="h-10 rounded-lg border px-4 text-sm hover:bg-gray-100 w-full sm:w-auto"
              onClick={() => {
                reset();
                onClose?.();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSend}
              onClick={handleSend}
              className="h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-black text-white px-4 text-sm font-medium disabled:opacity-50 w-full sm:w-auto"
              title={
                MAIL_ENDPOINT
                  ? "Send via backend"
                  : "No mail backend configured"
              }
            >
              <Send size={16} /> {sending ? "Sending..." : "Send Mail"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
