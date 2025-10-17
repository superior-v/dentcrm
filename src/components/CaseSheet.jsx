import { useRef, useState, useEffect } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Pencil1Icon,
  EyeOpenIcon,
  DownloadIcon,
  TrashIcon,
  FileTextIcon,
  UploadIcon,
  MagicWandIcon,
} from "@radix-ui/react-icons";
import { db, storage } from "../firebase";
import {
  ref as sref,
  uploadBytes,
  getDownloadURL,
  getBlob,
} from "firebase/storage";
import { doc, updateDoc, getDoc } from "firebase/firestore";
import { GoogleGenerativeAI } from "@google/generative-ai";

/* ---------------- Gemini (reads from Vite env) ---------------- */
const API_KEY =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_GEMINI_API_KEY) ||
  "";
const genAI = API_KEY ? new GoogleGenerativeAI(API_KEY) : null;

/* ---------------- Helpers ---------------- */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const dataUrl = String(fr.result || "");
      const base64 = dataUrl.split(",")[1] || "";
      resolve(base64);
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}
function assertAcceptableFile(file) {
  const MAX_MB = 10;
  if (file.size > MAX_MB * 1024 * 1024)
    throw new Error(`File too large. Max ${MAX_MB} MB.`);
  const allowed = /^(application\/pdf|image\/(png|jpe?g))$/i;
  if (!allowed.test(file.type))
    throw new Error("Unsupported file type. Use PDF, JPG, or PNG.");
}
const toBool = (v) => {
  if (typeof v === "boolean") return v;
  const s = String(v || "").toLowerCase();
  if (
    [
      "yes",
      "y",
      "true",
      "checked",
      "1",
      "tick",
      "marked",
      "pregnant",
      "nursing",
    ].some((k) => s.includes(k))
  )
    return true;
  if (
    ["no", "n", "false", "unchecked", "0", "unmarked", "not"].some(
      (k) => s === k
    )
  )
    return false;
  return false;
};
const ALLOWED_HABITS = [
  "Smoking",
  "Alcohol",
  "Chewing Tobacco",
  "Chewing Pan",
  "Chewing Betel Nut",
];
function normalizeList(x) {
  if (!x) return [];
  const arr = Array.isArray(x) ? x : String(x).split(/[,;|\n]/);
  return arr.map((s) => String(s).trim()).filter(Boolean);
}
function normalizeHabits(list) {
  const s = normalizeList(list).map((v) => v.toLowerCase());
  const out = [];
  if (s.some((t) => t.includes("smok"))) out.push("Smoking");
  if (s.some((t) => t.includes("alcohol") || t.includes("drink")))
    out.push("Alcohol");
  if (s.some((t) => t.includes("tobacco"))) out.push("Chewing Tobacco");
  if (s.some((t) => t.includes("pan"))) out.push("Chewing Pan");
  if (s.some((t) => t.includes("betel"))) out.push("Chewing Betel Nut");
  for (const v of s) {
    for (const a of ALLOWED_HABITS) {
      if (v === a.toLowerCase() && !out.includes(a)) out.push(a);
    }
  }
  return out;
}
function mergeUnion(a = [], b = []) {
  const set = new Set(
    [...normalizeList(a), ...normalizeList(b)]
      .map((v) => v.trim())
      .filter(Boolean)
  );
  return Array.from(set);
}
function mergeExtract(prev, next) {
  return {
    healthIssues: mergeUnion(prev.healthIssues, next.healthIssues),
    medications: mergeUnion(prev.medications, next.medications),
    allergies: mergeUnion(prev.allergies, next.allergies),
    habits: mergeUnion(
      normalizeHabits(prev.habits),
      normalizeHabits(next.habits)
    ),
    femaleSpecific: {
      pregnant:
        Boolean(prev.femaleSpecific?.pregnant) ||
        Boolean(next.femaleSpecific?.pregnant),
      nursingMother:
        Boolean(prev.femaleSpecific?.nursingMother) ||
        Boolean(next.femaleSpecific?.nursingMother),
    },
  };
}

/* ---------------- AI extraction (only the 5 groups) ---------------- */
async function extractFromFile(file) {
  if (!genAI) {
    console.warn(
      "[ExtractedData] Gemini not configured (no VITE_GEMINI_API_KEY)."
    );
    return {};
  }
  const base64 = await fileToBase64(file);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const prompt = `You are given a photo or PDF of a filled Indian dental case sheet.
Extract ONLY the following fields. If a field is unknown or absent, use an empty array [] or false as appropriate.
Return STRICT MINIFIED JSON (no comments, no extra keys, no prose, no code fences).

{
  "healthIssues": string[],
  "medications": string[],
  "allergies": string[],
  "habits": string[],               // allowed: Smoking, Alcohol, Chewing Tobacco, Chewing Pan, Chewing Betel Nut
  "femaleSpecific": { "pregnant": boolean, "nursingMother": boolean }
}`;

  const result = await model.generateContent({
    contents: [
      {
        role: "user",
        parts: [
          { text: prompt },
          { inlineData: { data: base64, mimeType: file.type } },
        ],
      },
    ],
  });

  const raw = result?.response?.text?.() ?? "";
  const cleaned = raw.replace(/```json|```/g, "").trim();

  try {
    const p = JSON.parse(cleaned);
    const out = {
      healthIssues: normalizeList(p?.healthIssues),
      medications: normalizeList(p?.medications),
      allergies: normalizeList(p?.allergies),
      habits: normalizeHabits(p?.habits),
      femaleSpecific: {
        pregnant: toBool(p?.femaleSpecific?.pregnant),
        nursingMother: toBool(p?.femaleSpecific?.nursingMother),
      },
    };
    return out;
  } catch {
    console.warn("[ExtractedData] Non-JSON or malformed output:", cleaned);
    return {};
  }
}

/* ---------------- Component ---------------- */
export default function CaseSheet({ patient }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState([]);

  // Only these extracted fields
  const [extracted, setExtracted] = useState({
    healthIssues: [],
    medications: [],
    allergies: [],
    habits: [],
    femaleSpecific: { pregnant: false, nursingMother: false },
  });

  const [error, setError] = useState("");
  const [extractStatus, setExtractStatus] = useState(""); // "", "extracting", "done", "error"
  const [rowStatus, setRowStatus] = useState({}); // { [fileId]: 'extracting'|'error'|'' }

  // simple edit mode
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(extracted);

  // track which file's extracted data is currently shown
  const [activeExtractedFileId, setActiveExtractedFileId] = useState(null);

  useEffect(() => setDraft(extracted), [extracted]);

  // Load files + any stored extractedData
  useEffect(() => {
    const run = async () => {
      if (!patient?.id) return setFiles([]);
      try {
        const ref = doc(db, "patients", patient.id);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          setFiles((data.files || []).map((f) => ({ extracted: false, ...f })));
          if (data.extractedData) {
            setExtracted((prev) => mergeExtract(prev, data.extractedData));
          }
          // set activeExtractedFileId only if there is a file marked as extracted
          const activeId =
            (data.files || []).find((f) => f.extracted)?.id || null;
          setActiveExtractedFileId(activeId);
        }
      } catch (e) {
        console.error("ExtractedData fetch error", e);
      }
    };
    run();
  }, [patient?.id]);

  const persistFiles = async (arr) => {
    if (!patient?.id) return;
    await updateDoc(doc(db, "patients", patient.id), { files: arr });
  };
  const persistExtracted = async (payload) => {
    if (!patient?.id) return;
    await updateDoc(doc(db, "patients", patient.id), {
      extractedData: payload,
    });
  };

  // mark a file as 'extracted: true' locally + Firestore, and set activeExtractedFileId
  const markFileExtracted = async (fileId) => {
    setFiles((curr) => {
      const updated = curr.map((f) => ({
        ...f,
        extracted: f.id === fileId,
      }));
      persistFiles(updated);
      return updated;
    });
    setActiveExtractedFileId(fileId);
  };

  // upload + extract immediately
  const handleFiles = async (fileList) => {
    setError("");
    if (!patient?.id) return setError("No patient ID.");

    const arr = Array.from(fileList || []);
    try {
      const uploaded = [];

      for (let i = 0; i < arr.length; i++) {
        const f = arr[i];
        assertAcceptableFile(f);

        const fid = `${Date.now()}_${i}`;
        // upload to storage
        const storageRef = sref(
          storage,
          `patients/${patient.id}/${fid}_${f.name}`
        );
        await uploadBytes(storageRef, f);
        const url = await getDownloadURL(storageRef);

        uploaded.push({
          id: fid,
          name: f.name,
          type: f.type?.toLowerCase().includes("pdf")
            ? "PDF"
            : /png|jpg|jpeg/i.test(f.type)
            ? "Image"
            : "File",
          size: `${(f.size / (1024 * 1024)).toFixed(1)} MB`,
          date: new Date().toISOString().slice(0, 10),
          url,
          extracted: false, // <-- default
        });

        // AI extraction
        if (f.type.startsWith("image/") || f.type === "application/pdf") {
          try {
            setExtractStatus("extracting");
            const ai = await extractFromFile(f);
            if (Object.keys(ai || {}).length) {
              const merged = mergeExtract(extracted, ai);
              setExtracted(merged);
              await persistExtracted(merged);

              // mark this just-uploaded file as extracted and set active
              uploaded.forEach((file, idx) => {
                file.extracted = idx === uploaded.length - 1;
              });
              setActiveExtractedFileId(fid);
              setExtractStatus("done");
            } else {
              setExtractStatus("error");
            }
          } catch (e) {
            console.error("[ExtractedData] extraction failed:", e);
            setExtractStatus("error");
          }
        }
      }

      // all other files except the newly uploaded one should not be extracted
      const updatedFiles = [
        ...uploaded,
        ...files.map((f) => ({ ...f, extracted: false })),
      ];
      setFiles(updatedFiles);
      await persistFiles(updatedFiles);
    } catch (e) {
      console.error("Upload error:", e);
      setError(e.message || "Upload failed");
      setExtractStatus("error");
    }
  };

  // Extract from an already uploaded file (CORS-safe)
  const extractFromExisting = async (meta) => {
    try {
      setRowStatus((s) => ({ ...s, [meta.id]: "extracting" }));
      const fileRef = sref(storage, meta.url);
      const blob = await getBlob(fileRef);
      const fallback =
        meta.type === "PDF"
          ? "application/pdf"
          : meta.type === "Image"
          ? "image/jpeg"
          : "application/octet-stream";
      const mime = blob.type || fallback;
      const file = new File([blob], meta.name || "case-sheet", { type: mime });

      const ai = await extractFromFile(file);
      if (Object.keys(ai || {}).length) {
        const merged = mergeExtract(extracted, ai);
        setExtracted(merged);
        await persistExtracted(merged);

        // mark this file as extracted and set active
        await markFileExtracted(meta.id);

        setRowStatus((s) => ({ ...s, [meta.id]: "" }));
      } else {
        setRowStatus((s) => ({ ...s, [meta.id]: "error" }));
      }
    } catch (e) {
      console.error("[ExtractedData] re-extract failed:", e);
      setRowStatus((s) => ({ ...s, [meta.id]: "error" }));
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

  const removeFile = async (id) => {
    const updated = files.filter((f) => f.id !== id);
    if (patient?.id) await persistFiles(updated);
    setFiles(updated);
    if (activeExtractedFileId === id) setActiveExtractedFileId(null);
  };

  // Save edits
  const [savingEdit, setSavingEdit] = useState(false);
  const saveDraft = async () => {
    setSavingEdit(true);
    const cleaned = {
      healthIssues: normalizeList(draft.healthIssues),
      medications: normalizeList(draft.medications),
      allergies: normalizeList(draft.allergies),
      habits: normalizeHabits(draft.habits),
      femaleSpecific: {
        pregnant: Boolean(draft.femaleSpecific?.pregnant),
        nursingMother: Boolean(draft.femaleSpecific?.nursingMother),
      },
    };
    setExtracted(cleaned);
    await persistExtracted(cleaned);
    setSavingEdit(false);
    setEditing(false);
  };

  return (
    <Tooltip.Provider>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          {/* Upload */}
          <section className="bg-white rounded-xl border border-gray-200">
            <header className="px-4 sm:px-5 py-3 sm:py-4 border-b">
              <h3 className="text-sm font-semibold">Upload Case Sheet</h3>
            </header>

            <div className="p-4 sm:p-5">
              <div
                onDrop={onDrop}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onClick={() => fileInputRef.current?.click()}
                className={[
                  "rounded-xl border-2 border-dashed p-6 sm:p-10 text-center transition cursor-pointer",
                  "border-gray-300",
                  isDragging ? "bg-gray-50" : "bg-white",
                ].join(" ")}
              >
                <div className="flex flex-col items-center gap-2">
                  <div className="h-10 w-10 rounded-full bg-gray-100 text-gray-600 grid place-items-center">
                    <UploadIcon />
                  </div>
                  <p className="text-sm text-gray-700">
                    Drag and drop your files here, or tap to browse
                  </p>
                  <p className="text-xs text-gray-400">
                    Supports PDF, JPG, PNG up to 10MB
                  </p>
                  {error && (
                    <p className="text-xs text-red-600 mt-2">{error}</p>
                  )}
                  {extractStatus === "extracting" && (
                    <p className="text-xs text-blue-600 mt-2">
                      Extracting details with AI…
                    </p>
                  )}
                  {extractStatus === "done" && (
                    <p className="text-xs text-green-600 mt-2">
                      Details extracted and saved.
                    </p>
                  )}
                  {extractStatus === "error" && (
                    <p className="text-xs text-amber-600 mt-2">
                      Couldn’t extract details. Check console logs.
                    </p>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
          </section>

          {/* Uploaded Files */}
          <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <header className="px-4 sm:px-5 py-3 sm:py-4 border-b">
              <h3 className="text-sm font-semibold">Uploaded Files</h3>
            </header>

            {/* Mobile card list */}
            <div className="md:hidden">
              <ul className="divide-y">
                {files.map((f) => (
                  <li key={f.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="h-8 w-8 rounded bg-gray-100 text-gray-600 grid place-items-center shrink-0">
                            <FileTextIcon />
                          </span>
                          <button
                            className="text-left font-medium text-gray-800 underline decoration-dotted hover:decoration-solid break-words"
                            onClick={() => extractFromExisting(f)}
                            title="Extract details from this file"
                          >
                            {f.name}
                          </button>

                          {/* Active pill */}
                          {activeExtractedFileId === f.id && (
                            <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] px-2 py-0.5">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {f.type} • {f.size} • {f.date}
                          {rowStatus[f.id] === "extracting" && (
                            <span className="ml-2 text-blue-600">
                              Extracting…
                            </span>
                          )}
                          {rowStatus[f.id] === "error" && (
                            <span className="ml-2 text-amber-600">
                              Failed to extract
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
                        <IconButton label="View">
                          <EyeOpenIcon
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(
                                f.url,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }}
                          />
                        </IconButton>
                        <IconButton label="Download">
                          <DownloadIcon
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(
                                f.url,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }}
                          />
                        </IconButton>
                        <IconButton
                          label="Delete"
                          className="text-red-600 hover:bg-red-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile(f.id);
                          }}
                        >
                          <TrashIcon />
                        </IconButton>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => extractFromExisting(f)}
                        className="inline-flex items-center gap-1 rounded border border-gray-200 px-2.5 py-1.5 text-xs hover:bg-gray-50"
                        title={
                          activeExtractedFileId === f.id
                            ? "Re-extract from this file"
                            : "Extract details"
                        }
                      >
                        <MagicWandIcon />{" "}
                        {activeExtractedFileId === f.id
                          ? "Re-extract"
                          : "Extract details"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block">
              <div className="w-full">
                <div className="grid grid-cols-[minmax(0,1fr)_120px_120px_200px] px-5 py-2 text-[12px] text-gray-500 border-b bg-gray-50">
                  <div>FILENAME (click to extract)</div>
                  <div>TYPE</div>
                  <div>UPLOADED ON</div>
                  <div>ACTIONS</div>
                </div>

                <ul className="divide-y">
                  {files.map((f) => (
                    <li
                      key={f.id}
                      className="grid grid-cols-[minmax(0,1fr)_120px_120px_200px] items-center px-5 py-3 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-8 w-8 rounded bg-gray-100 text-gray-600 grid place-items-center shrink-0">
                          <FileTextIcon />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              className="text-left text-gray-800 underline decoration-dotted hover:decoration-solid truncate"
                              onClick={() => extractFromExisting(f)}
                              title="Extract details from this file"
                            >
                              {f.name}
                            </button>

                            {/* Active pill */}
                            {activeExtractedFileId === f.id && (
                              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] px-2 py-0.5">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500">
                            {f.type} • {f.size}
                            {rowStatus[f.id] === "extracting" && (
                              <span className="ml-2 text-blue-600">
                                Extracting…
                              </span>
                            )}
                            {rowStatus[f.id] === "error" && (
                              <span className="ml-2 text-amber-600">
                                Failed to extract
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-gray-700">{f.type}</div>
                      <div className="text-gray-700">{f.date}</div>

                      <div className="flex items-center gap-3">
                        <IconButton label="View">
                          <EyeOpenIcon
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(
                                f.url,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }}
                          />
                        </IconButton>
                        <IconButton label="Download">
                          <DownloadIcon
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(
                                f.url,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }}
                          />
                        </IconButton>
                        <IconButton
                          label={
                            activeExtractedFileId === f.id
                              ? "Re-extract"
                              : "Extract details"
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            extractFromExisting(f);
                          }}
                        >
                          <MagicWandIcon />
                        </IconButton>
                        <IconButton
                          label="Delete"
                          className="text-red-600 hover:bg-red-50"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile(f.id);
                          }}
                        >
                          <TrashIcon />
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN — Extracted Data */}
        <aside className="bg-white rounded-xl border border-gray-200">
          <header className="px-4 sm:px-5 py-3 sm:py-4 border-b flex items-center justify-between">
            <h3 className="text-sm font-semibold">Extracted Data</h3>
            {!editing ? (
              <button
                className="text-xs inline-flex items-center gap-1 text-gray-600 hover:text-gray-800"
                onClick={() => setEditing(true)}
              >
                <Pencil1Icon /> Edit
              </button>
            ) : null}
          </header>

          {!editing ? (
            <div className="p-4 sm:p-5 space-y-5">
              <ExtractSection
                title="Health Issues"
                items={extracted.healthIssues}
                highlight
              />
              <ExtractSection
                title="Medications"
                items={extracted.medications}
                emptyText="No medications found"
              />
              <ExtractSection
                title="Allergies"
                items={extracted.allergies}
                emptyText="No allergies found"
              />
              <ExtractSection
                title="Habits"
                items={extracted.habits}
                emptyText="No habits found"
              />
              <FemaleSection female={extracted.femaleSpecific} />
            </div>
          ) : (
            <div className="p-4 sm:p-5 space-y-5">
              <EditList
                label="Health Issues (comma separated)"
                value={normalizeList(draft.healthIssues).join(", ")}
                onChange={(v) =>
                  setDraft((d) => ({ ...d, healthIssues: normalizeList(v) }))
                }
                highlight
              />
              <EditList
                label="Medications (comma separated)"
                value={normalizeList(draft.medications).join(", ")}
                onChange={(v) =>
                  setDraft((d) => ({ ...d, medications: normalizeList(v) }))
                }
              />
              <EditList
                label="Allergies (comma separated)"
                value={normalizeList(draft.allergies).join(", ")}
                onChange={(v) =>
                  setDraft((d) => ({ ...d, allergies: normalizeList(v) }))
                }
              />
              <EditList
                label='Habits (comma separated — only recognized: "Smoking, Alcohol, Chewing Tobacco, Chewing Pan, Chewing Betel Nut")'
                value={normalizeList(draft.habits).join(", ")}
                onChange={(v) =>
                  setDraft((d) => ({ ...d, habits: normalizeList(v) }))
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Toggle
                  label="Pregnant"
                  checked={draft.femaleSpecific.pregnant}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      femaleSpecific: { ...d.femaleSpecific, pregnant: v },
                    }))
                  }
                />
                <Toggle
                  label="Nursing Mother"
                  checked={draft.femaleSpecific.nursingMother}
                  onChange={(v) =>
                    setDraft((d) => ({
                      ...d,
                      femaleSpecific: { ...d.femaleSpecific, nursingMother: v },
                    }))
                  }
                />
              </div>
              <div className="pt-1 flex gap-2">
                <button
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 text-sm border rounded-md hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={saveDraft}
                  disabled={savingEdit}
                  className="px-5 py-2 text-sm bg-black text-white rounded-md hover:opacity-90 disabled:opacity-60"
                >
                  {savingEdit ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </Tooltip.Provider>
  );
}

/* ---------- Small helper components ---------- */
function IconButton({ children, label, className = "", ...props }) {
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
function Chip({ children, highlight = false }) {
  return (
    <span
      className={
        "inline-flex items-center rounded-full border px-2 py-1 text-xs mr-2 mb-2 " +
        (highlight
          ? "bg-amber-50 border-amber-200 text-amber-800"
          : "bg-gray-50 border-gray-200 text-gray-700")
      }
    >
      {children}
    </span>
  );
}
function ExtractSection({
  title,
  items = [],
  emptyText = "Not found",
  highlight = false,
}) {
  const has = items && items.length > 0;
  return (
    <section className="border rounded-lg">
      <div className="px-3 py-2 border-b text-sm font-medium text-gray-800 bg-gray-50">
        {title}
      </div>
      <div className="p-3">
        {has ? (
          <div className="flex flex-wrap">
            {items.map((t, i) => (
              <Chip key={i} highlight={highlight}>
                {t}
              </Chip>
            ))}
          </div>
        ) : (
          <div className="text-sm text-gray-400">{emptyText}</div>
        )}
      </div>
    </section>
  );
}
function FemaleSection({ female }) {
  const pills = [];
  if (female?.pregnant) pills.push("Pregnant");
  if (female?.nursingMother) pills.push("Nursing Mother");
  const has = pills.length > 0;
  return (
    <section className="border rounded-lg">
      <div className="px-3 py-2 border-b text-sm font-medium text-gray-800 bg-gray-50">
        Female Specific
      </div>
      <div className="p-3">
        {has ? (
          <div className="flex flex-wrap">
            {pills.map((p, i) => (
              <Chip key={i}>{p}</Chip>
            ))}
          </div>
        ) : (
          <div className="text-sm text-gray-400">Not applicable</div>
        )}
      </div>
    </section>
  );
}
function EditList({ label, value, onChange, highlight = false }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-gray-600">{label}</div>
      <input
        className={
          "w-full rounded-lg border px-3 py-2 text-sm text-gray-800 " +
          (highlight
            ? "bg-amber-50 border-amber-200"
            : "bg-gray-50 border-gray-200")
        }
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Comma separated values"
      />
    </div>
  );
}
function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between rounded-lg border px-3 py-2">
      <span className="text-sm text-gray-700">{label}</span>
      <input
        type="checkbox"
        className="h-4 w-4"
        checked={!!checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
