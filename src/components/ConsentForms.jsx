import { useRef, useState, useEffect } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Eye,
  Download,
  Trash2,
  Upload,
  FileText,
  RefreshCw,
} from "lucide-react";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { db, storage } from "../firebase";
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
} from "firebase/firestore";

/* ---------- UI helpers ---------- */
function IconButton({ label, children, className = "", ...props }) {
  return (
    <Tooltip.Root delayDuration={200}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className={`h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-gray-700 ${className}`}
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
}

function assertAcceptableFile(file) {
  const MAX_MB = 10;
  if (file.size > MAX_MB * 1024 * 1024)
    throw new Error(`File too large. Max ${MAX_MB} MB.`);
  const allowed = /^(application\/pdf|image\/(png|jpe?g))$/i;
  if (!allowed.test(file.type))
    throw new Error("Unsupported file type. Use PDF, JPG, or PNG.");
}

/* ---------- Component ---------- */
export default function ConsentForms({ patientId }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [replacingId, setReplacingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  // realtime list
  useEffect(() => {
    if (!patientId) {
      setError("No patient ID provided");
      return;
    }
    setLoading(true);
    const consentRef = collection(db, "patients", patientId, "consent_forms");
    const unsub = onSnapshot(
      consentRef,
      (qs) => {
        const arr = qs.docs.map((d) => ({ id: d.id, ...d.data() }));
        setForms(arr);
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error("onSnapshot(consent_forms) failed:", err);
        setError("Failed to fetch forms: " + err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [patientId]);

  async function uploadOneFile(file) {
    assertAcceptableFile(file);

    const storageRefObj = ref(
      storage,
      `consent_forms/${patientId}/${file.name}_${Date.now()}`
    );
    const snapshot = await uploadBytes(storageRefObj, file);
    const downloadURL = await getDownloadURL(snapshot.ref);

    const details = {
      type: file.name.replace(/\.[^/.]+$/, ""),
      version: "Version 1",
      uploadedOn: new Date().toISOString().slice(0, 10),
      status: "Active", // kept for backward-compat, not shown in UI
      size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      kind: file.type?.toLowerCase().includes("pdf") ? "PDF" : "File",
      fileURL: downloadURL,
      storagePath: storageRefObj.fullPath,
    };

    await addDoc(
      collection(db, "patients", patientId, "consent_forms"),
      details
    );
    return details;
  }

  const handleFiles = async (fileList) => {
    if (!patientId) {
      setError("No patient ID provided for upload");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const arr = Array.from(fileList || []);
      for (const f of arr) {
        try {
          await uploadOneFile(f);
        } catch (e) {
          console.error("Per-file upload failed:", e);
          setError((prev) => prev ?? e.message);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  };
  const onDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const onDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  async function removeForm(id) {
    try {
      const target = forms.find((f) => f.id === id);
      if (target) {
        if (target.storagePath) {
          await deleteObject(ref(storage, target.storagePath));
        } else if (target.fileURL) {
          await deleteObject(ref(storage, target.fileURL));
        }
      }
      await deleteDoc(doc(db, "patients", patientId, "consent_forms", id));
    } catch (err) {
      console.error("Delete failed:", err);
      setError("Delete failed: " + err.message);
    }
  }

  function startReplace(id) {
    setReplacingId(id);
    fileInputRef.current?.click();
  }

  async function onFileInputChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !replacingId) return;

    setLoading(true);
    setError(null);
    try {
      assertAcceptableFile(file);

      const storageRefObj = ref(
        storage,
        `consent_forms/${patientId}/${file.name}_${Date.now()}`
      );
      const snapshot = await uploadBytes(storageRefObj, file);
      const downloadURL = await getDownloadURL(snapshot.ref);

      const updated = {
        type: file.name.replace(/\.[^/.]+$/, ""),
        uploadedOn: new Date().toISOString().slice(0, 10),
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        fileURL: downloadURL,
        storagePath: storageRefObj.fullPath,
        kind: file.type?.toLowerCase().includes("pdf") ? "PDF" : "File",
      };

      await updateDoc(
        doc(db, "patients", patientId, "consent_forms", replacingId),
        updated
      );
    } catch (err) {
      console.error("Replace failed:", err);
      setError("Replace failed: " + err.message);
    } finally {
      setReplacingId(null);
      setLoading(false);
    }
  }

  /* ---------- Reliable download via Blob ---------- */
  async function downloadFile(meta) {
    if (!meta?.fileURL) return;
    try {
      setDownloadingId(meta.id);
      const res = await fetch(meta.fileURL, { mode: "cors" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();

      // pick a nice extension
      const ct = res.headers.get("content-type") || blob.type || "";
      let ext = "";
      if (/pdf/i.test(ct)) ext = "pdf";
      else if (/png/i.test(ct)) ext = "png";
      else if (/jpe?g/i.test(ct)) ext = "jpg";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${meta.type || "consent-form"}${ext ? "." + ext : ""}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Download failed:", e);
      setError("Download failed. Please try again.");
    } finally {
      setDownloadingId(null);
    }
  }

  if (!patientId) {
    return (
      <div className="rounded-lg border p-4 text-sm text-red-600 bg-red-50">
        No patient ID provided.
      </div>
    );
  }

  return (
    <Tooltip.Provider>
      <div className="grid grid-cols-1 gap-6">
        {/* Upload */}
        <section className="bg-white rounded-xl border border-gray-200">
          <header className="px-5 py-4 border-b">
            <h3 className="text-sm font-semibold">Upload Consent Form</h3>
          </header>
          <div className="p-4 sm:p-5">
            <div
              onDrop={onDrop}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              className={`rounded-xl border-2 border-dashed p-6 sm:p-10 text-center transition ${
                isDragging ? "bg-gray-50" : "bg-white"
              } border-gray-300`}
            >
              <div className="flex flex-col items-center gap-2">
                <div className="h-10 w-10 rounded-full bg-gray-100 text-gray-600 grid place-items-center">
                  <Upload size={18} />
                </div>
                <p className="text-sm text-gray-700">
                  Upload signed consent forms
                </p>
                <p className="text-xs text-gray-400">
                  Supports PDF, JPG, PNG up to 10MB
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 inline-flex items-center rounded-md bg-black px-4 py-2 text-sm text-white hover:opacity-90"
                  disabled={loading}
                >
                  {loading ? "Working..." : "Choose Files"}
                </button>
                {error && <p className="text-red-500 text-xs mt-2">{error}</p>}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (replacingId) {
                      onFileInputChange(e);
                    } else {
                      handleFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* List */}
        <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <header className="px-5 py-4 border-b">
            <h3 className="text-sm font-semibold">Consent Forms</h3>
          </header>
          {/* Desktop header */}
          <div className="hidden md:grid grid-cols-[1fr_110px_1fr] px-5 py-2 text-[12px] text-gray-500 border-b bg-gray-50">
            <div>FORM TYPE</div>
            <div className="text-center">UPLOADED ON</div>
            <div className="pl-80">ACTIONS</div>
          </div>

          <ul className="divide-y">
            {loading && forms.length === 0 ? (
              <li className="px-5 py-3 text-center text-gray-500">
                Loading...
              </li>
            ) : forms.length === 0 ? (
              <li className="px-5 py-3 text-center text-gray-500">
                No consent forms uploaded yet.
              </li>
            ) : (
              forms.map((f) => (
                <li key={f.id}>
                  {/* Desktop row */}
                  <div className="hidden md:grid grid-cols-[1fr_110px_1fr] items-center px-5 py-3 text-sm">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 h-8 w-8 rounded bg-gray-100 text-gray-600 grid place-items-center">
                        <FileText size={16} />
                      </span>
                      <div>
                        <div className="text-gray-800">
                          {f.type || "Unknown"}
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {f.version || "N/A"}
                        </div>
                      </div>
                    </div>
                    <div className="text-center text-gray-700">
                      {f.uploadedOn || "N/A"}
                    </div>
                    <div className="pl-80 flex items-center gap-2">
                      <IconButton
                        label="View"
                        onClick={() => {
                          if (f.fileURL)
                            window.open(f.fileURL, "_blank", "noopener");
                        }}
                      >
                        <Eye size={16} />
                      </IconButton>

                      <IconButton
                        label={
                          downloadingId === f.id ? "Downloading…" : "Download"
                        }
                        onClick={() => downloadFile(f)}
                        disabled={downloadingId === f.id}
                      >
                        <Download size={16} />
                      </IconButton>

                      <IconButton
                        label="Delete"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => removeForm(f.id)}
                        disabled={loading}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </div>
                  </div>

                  {/* Mobile card */}
                  <div className="md:hidden px-4 py-3 text-sm space-y-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="mt-0.5 h-8 w-8 rounded bg-gray-100 text-gray-600 grid place-items-center shrink-0">
                        <FileText size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-gray-800 truncate">
                          {f.type || "Unknown"}
                        </div>
                        <div className="text-[11px] text-gray-500">
                          {f.version || "N/A"}
                        </div>
                        <div className="text-[12px] text-gray-600">
                          <span className="text-gray-500">Uploaded:</span>{" "}
                          {f.uploadedOn || "N/A"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      <IconButton
                        label="View"
                        onClick={() => {
                          if (f.fileURL)
                            window.open(f.fileURL, "_blank", "noopener");
                        }}
                      >
                        <Eye size={16} />
                      </IconButton>
                      <IconButton
                        label={
                          downloadingId === f.id ? "Downloading…" : "Download"
                        }
                        onClick={() => downloadFile(f)}
                        disabled={downloadingId === f.id}
                      >
                        <Download size={16} />
                      </IconButton>
                      <button
                        type="button"
                        onClick={() => startReplace(f.id)}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50"
                        disabled={loading}
                        title="Replace file"
                      >
                        <RefreshCw size={14} />
                      </button>
                      <IconButton
                        label="Delete"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => removeForm(f.id)}
                        disabled={loading}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </Tooltip.Provider>
  );
}
