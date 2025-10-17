// src/pages/PatientDetail.jsx
import * as Tabs from "@radix-ui/react-tabs";
import { useNavigate, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import {
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
} from "firebase/firestore";
import backIcon from "../assets/icons/back.svg";
import Sidebar from "../components/Sidebar";
import ScheduleAppointmentModal from "../components/ScheduleAppointmentModal";
import CaseSheet from "../components/CaseSheet";
import ConsentForms from "../components/ConsentForms";
import Treatment from "../components/Treatment";
import PatientPayments from "../components/Payments";
import Spinner from "../components/Spinner";
import SendMail from "../components/SendMail";
import AddVisitModal from "../components/AddVisitModal";
import PatientFormModal from "../components/PatientFormModal";

// Inline InfoIcon component as a fallback
const InfoIcon = ({ className }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    viewBox="0 0 24 24"
  >
    <circle cx="12" cy="12" r="10" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 16h.01" />
  </svg>
);

export default function PatientDetail() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showApptModal, setShowApptModal] = useState(false);
  const [addVisitModalOpen, setAddVisitModalOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [showHealthPopup, setShowHealthPopup] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [patient, setPatient] = useState(null);
  const [visits, setVisits] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [extractedData, setExtractedData] = useState(null);

  const [notes, setNotes] = useState("");
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const [mailRepliesCount, setMailRepliesCount] = useState(0);

  useEffect(() => {
    (async () => {
      if (!id) return;
      try {
        const ref = doc(db, "patients", id);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          setPatient({ id, ...data });
          setNotes(data.notes || "");
          if (data.extractedData) {
            setExtractedData(data.extractedData);
          }
        } else {
          setPatient(null);
        }
      } finally {
        setInitialLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const patientRef = doc(db, "patients", id);
    const unsub = onSnapshot(
      patientRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.extractedData) {
            setExtractedData(data.extractedData);
          }
        }
      },
      (err) => console.error("patient data listener error:", err)
    );
    return () => unsub();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const ref = collection(db, "patients", id, "visits");
    const unsub = onSnapshot(
      ref,
      (qs) => {
        const arr = qs.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.date < b.date ? 1 : -1));
        setVisits(arr);
      },
      (err) => console.error("visits listener error:", err)
    );
    return () => unsub();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const apptRef = collection(db, "patients", id, "appointments");
    const unsub = onSnapshot(
      query(apptRef),
      (qs) => setAppointments(qs.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("appointments listener error:", err)
    );
    return () => unsub();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const mailsRef = collection(db, "patients", id, "lab_mails");
    const unsub = onSnapshot(
      mailsRef,
      (qs) => {
        const toDate = (v) => v?.toDate?.() ?? (v ? new Date(v) : null);
        let total = 0;
        qs.forEach((d) => {
          const x = d.data() || {};
          const replies =
            typeof x.repliesCount === "number" ? x.repliesCount : null;
          const seen =
            typeof x.seenRepliesCount === "number" ? x.seenRepliesCount : 0;
          if (replies !== null) {
            total += Math.max(0, replies - seen);
            return;
          }
          const lastInboundAt = toDate(x.lastInboundAt);
          const lastSeenAt = toDate(x.lastSeenAt);
          const hadInbound = Boolean(x.hasInbound || lastInboundAt);
          if (!hadInbound) return;
          if (lastInboundAt) {
            const read = lastSeenAt && lastSeenAt >= lastInboundAt;
            total += read ? 0 : 1;
          } else {
            total += x.inboundSeen ? 0 : 1;
          }
        });
        setMailRepliesCount(total);
      },
      (e) => console.error("lab_mails replies listener failed:", e)
    );
    return () => unsub();
  }, [id]);

  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    navigate("/login");
  };

  const handleSaveVisit = async (visitData) => {
    if (!id) return;
    try {
      const visitsRef = collection(db, "patients", id, "visits");
      await addDoc(visitsRef, visitData);
      setAddVisitModalOpen(false);
    } catch (e) {
      console.error("Error saving visit:", e);
      alert("Failed to save visit");
    }
  };

  async function handleSaveProfile(updatedFields) {
    if (!id) return;
    try {
      await updateDoc(doc(db, "patients", id), {
        ...updatedFields,
        updatedAt: serverTimestamp(),
      });
      setPatient((prev) => ({ ...prev, ...updatedFields }));
      setEditProfileOpen(false);
    } catch (e) {
      console.error("Failed to update profile:", e);
      alert("Failed to update profile");
    }
  }

  const nextAppointment = useMemo(() => {
    const now = Date.now();
    return appointments
      .filter((a) => {
        const t = Date.parse(a.startAt || "");
        return Number.isFinite(t) && t >= now && a.status !== "canceled";
      })
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  }, [appointments]);

  const RECENT_TREATMENT_LIMIT = 4;
  const recentVisits = useMemo(() => {
    const sorted = [...visits].sort((a, b) => (a.date < b.date ? 1 : -1));
    return sorted.slice(0, RECENT_TREATMENT_LIMIT);
  }, [visits]);

  async function saveNotes() {
    if (!id) return;
    setSavingNotes(true);
    try {
      await updateDoc(doc(db, "patients", id), {
        notes: draftNotes,
        notesUpdatedAt: serverTimestamp(),
      });
      setNotes(draftNotes);
      setIsEditingNotes(false);
    } catch (e) {
      console.error(e);
    } finally {
      setSavingNotes(false);
    }
  }

  const HealthIssueChip = ({ children }) => (
    <span className="inline-flex items-center rounded-full bg-red-50 border border-red-200 text-red-700 px-2 py-1 text-xs mr-2 mb-1">
      {children}
    </span>
  );

  if (initialLoading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onLogout={handleLogout}
        />
        <div className="flex-1 flex items-center justify-center md:ml-60">
          <Spinner size={22} />
        </div>
      </div>
    );
  }
  if (!patient) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onLogout={handleLogout}
        />
        <div className="flex-1 flex items-center justify-center md:ml-60 text-sm text-gray-500">
          Patient not found.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onLogout={handleLogout}
        />

        <div className="flex-1 flex flex-col md:ml-60 min-h-screen">
          <header className="sticky top-0 z-[100] flex h-14 sm:h-16 items-center justify-between border-b border-gray-200 bg-white px-3 sm:px-6">
            <div className="flex items-center gap-2">
              <button
                className="md:hidden -ml-1 mr-2 p-2 rounded hover:bg-gray-100"
                aria-label="Open menu"
                onClick={() => setDrawerOpen(true)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 text-gray-700"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              <img
                src={backIcon}
                alt="Back"
                className="w-4 h-4 cursor-pointer"
                onClick={() => navigate("/patients")}
              />

              <h1 className="text-sm sm:text-base text-gray-600 flex items-center gap-1">
                <span className="font-medium text-gray-800 hidden sm:inline">
                  Patients &amp; Consent
                </span>
                <span className="text-gray-400 hidden sm:inline">›</span>
                <span className="font-medium text-gray-800">Patient Data</span>
              </h1>
            </div>
            <div className="hidden sm:grid h-8 w-8 rounded-full bg-gray-800 text-white place-items-center text-xs">
              DR
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
            <div className="bg-white border rounded-xl p-4 sm:p-5">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 rounded-full bg-gray-200 text-gray-700 text-base sm:text-lg grid place-items-center font-semibold">
                  {patient.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <div className="text-base sm:text-lg font-semibold truncate">
                      {patient.name}
                    </div>
                    {extractedData?.healthIssues?.length > 0 && (
                      <button
                        onClick={() => setShowHealthPopup(true)}
                        className="p-1 rounded hover:bg-gray-100"
                      >
                        <InfoIcon className="w-4 h-4 text-gray-600" />
                      </button>
                    )}
                    <button
                      onClick={() => setEditProfileOpen(true)}
                      className="p-1.5 rounded hover:bg-gray-100"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="w-4 h-4 text-gray-600"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                      </svg>
                    </button>
                  </div>
                  <div className="text-xs sm:text-sm text-gray-600 flex flex-wrap gap-x-2 gap-y-1">
                    <span>{patient.age} years</span>
                    <span>•</span>
                    <span>{patient.gender}</span>
                  </div>
                  <div className="text-xs sm:text-sm text-gray-500 mt-1 break-all">
                    {patient.phone} &nbsp; | &nbsp; {patient.email}
                  </div>
                </div>
                {extractedData?.healthIssues?.length > 0 && (
                  <div className="ml-4 p-2 bg-red-50 border border-red-100 rounded-lg">
                    <div className="flex items-center gap-1 text-red-700">
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <span className="text-sm font-medium">Health Issues</span>
                    </div>
                    <button
                      onClick={() => setShowHealthPopup(true)}
                      className="mt-1 text-xs text-red-600 underline hover:text-red-800"
                    >
                      View Details
                    </button>
                  </div>
                )}
              </div>
            </div>

            <Tabs.Root
              defaultValue="overview"
              className="space-y-4 sm:space-y-6"
            >
              <div className="-mx-3 sm:mx-0 px-3 sm:px-0 overflow-x-auto snap-x snap-mandatory">
                <Tabs.List className="flex gap-5 border-b pb-1 text-sm min-w-max">
                  {[
                    "overview",
                    "case",
                    "consent",
                    "treatment",
                    "sendmail",
                    "payments",
                  ].map((tab) => (
                    <Tabs.Trigger
                      key={tab}
                      value={tab}
                      className="shrink-0 snap-start capitalize data-[state=active]:font-medium border-b-2 border-transparent data-[state=active]:border-black pb-1"
                    >
                      {tab === "sendmail" ? (
                        <span className="inline-flex items-center gap-2">
                          Send Mail
                        </span>
                      ) : (
                        tab.replace(/^\w/, (c) => c.toUpperCase())
                      )}
                    </Tabs.Trigger>
                  ))}
                </Tabs.List>
              </div>

              <Tabs.Content
                value="overview"
                className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6"
              >
                <div className="bg-white p-4 sm:p-5 rounded border space-y-3">
                  <h2 className="text-sm font-semibold">Patient Information</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 text-sm text-gray-700 gap-y-2">
                    <div>
                      <div className="text-gray-500 text-xs">Phone</div>
                      <div className="break-all">{patient.phone}</div>
                    </div>
                    <div>
                      <div className="text-gray-500 text-xs">Email</div>
                      <div className="break-all">{patient.email}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-gray-500 text-xs">Address</div>
                      <div className="whitespace-pre-wrap break-words">
                        {patient.address}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-gray-500 text-xs">
                        Emergency Contact
                      </div>
                      <div className="break-words">
                        {patient.emergencyName} ({patient.relationship}) –{" "}
                        {patient.emergencyPhone}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-4 sm:p-5 rounded border space-y-3">
                  <h2 className="text-sm font-semibold">Notes</h2>
                  {!isEditingNotes ? (
                    <>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">
                        {notes || "No notes yet."}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftNotes(notes || "");
                          setIsEditingNotes(true);
                        }}
                        className="text-sm text-blue-600"
                      >
                        Edit Notes
                      </button>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <textarea
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        rows={5}
                        className="w-full border rounded-md px-3 py-2 text-sm"
                        placeholder="Type patient notes..."
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingNotes(false);
                            setDraftNotes(notes || "");
                          }}
                          className="px-4 py-2 text-sm border rounded-md hover:bg-gray-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={saveNotes}
                          disabled={savingNotes}
                          className="px-5 py-2 text-sm bg-black text-white rounded-md hover:opacity-90 disabled:opacity-60"
                        >
                          {savingNotes ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white p-4 sm:p-5 rounded border space-y-3 md:col-span-1">
                  <h2 className="text-sm font-semibold">Recent Treatments</h2>
                  <div>
                    {recentVisits.length > 0 ? (
                      recentVisits.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between py-3 border-b last:border-b-0"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-sm truncate">
                              {Array.isArray(v.items)
                                ? v.items.map((it) => it.label).join(", ")
                                : "—"}
                            </div>
                            <div className="text-[11px] text-gray-500">
                              {v.date}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-medium">
                              ₹
                              {Array.isArray(v.items)
                                ? v.items.reduce(
                                    (s, it) => s + (Number(it.amount) || 0),
                                    0
                                  ) - (Number(v.discount) || 0)
                                : 0}
                            </div>
                            <div className="text-[11px] text-gray-500">
                              {v.status || "Completed"}
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-2 text-gray-400">
                        No treatments yet
                      </div>
                    )}
                  </div>
                  {visits.length > recentVisits.length && (
                    <div className="pt-2 text-xs text-gray-500">
                      Showing {RECENT_TREATMENT_LIMIT} of {visits.length}
                    </div>
                  )}
                </div>

                <div className="bg-white p-4 sm:p-5 rounded border space-y-3 md:col-span-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Next Appointment</h2>
                    <button
                      className="text-sm text-blue-600"
                      onClick={() => setShowApptModal(true)}
                    >
                      Schedule
                    </button>
                  </div>
                  <div className="bg-gray-50 border p-3 rounded flex items-center justify-between">
                    {nextAppointment ? (
                      <>
                        <div className="min-w-0">
                          <div className="font-medium text-sm">
                            {nextAppointment.type || "Appointment"}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(nextAppointment.startAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right text-xs text-gray-600">
                          {nextAppointment.sendVia} •{" "}
                          {(nextAppointment.reminderTimes || []).join(", ")}
                        </div>
                      </>
                    ) : (
                      <div>
                        <div className="font-medium text-sm">—</div>
                        <div className="text-xs text-gray-500">
                          No appointment
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Tabs.Content>

              <Tabs.Content value="case">
                <CaseSheet patient={patient} />
              </Tabs.Content>

              <Tabs.Content value="consent">
                <ConsentForms patientId={id} />
              </Tabs.Content>

              <Tabs.Content value="treatment">
                <Treatment
                  patientId={id}
                  patient={patient}
                  visits={visits}
                  onAddVisit={() => setAddVisitModalOpen(true)}
                />
              </Tabs.Content>

              <Tabs.Content value="sendmail">
                <SendMail patientId={id} patient={patient} />
              </Tabs.Content>

              <Tabs.Content value="payments">
                <PatientPayments patient={patient} />
              </Tabs.Content>
            </Tabs.Root>
          </div>
        </div>
      </div>

      {/* Health Popup Modal - Moved outside main content div */}
      {showHealthPopup && extractedData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[500]">
          <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-md relative z-[501]">
            <h2 className="text-lg font-semibold mb-4">
              Patient Health Details
            </h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium">Health Issues</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {extractedData.healthIssues.map((issue, i) => (
                    <HealthIssueChip key={i}>{issue}</HealthIssueChip>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-sm font-medium">Medications</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {extractedData.medications &&
                  extractedData.medications.length > 0 ? (
                    extractedData.medications.map((med, i) => (
                      <HealthIssueChip key={i}>{med}</HealthIssueChip>
                    ))
                  ) : (
                    <p className="text-gray-500">No medications recorded</p>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowHealthPopup(false)}
              className="mt-6 w-full bg-black text-white py-2 rounded-md hover:bg-gray-800"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {showApptModal && (
        <ScheduleAppointmentModal
          patientId={id}
          defaultPhone={patient.phone || ""}
          onClose={() => setShowApptModal(false)}
        />
      )}

      {addVisitModalOpen && (
        <AddVisitModal
          open={addVisitModalOpen}
          onClose={() => setAddVisitModalOpen(false)}
          onSave={(payload) =>
            handleSaveVisit({
              ...payload,
              patientId: patient.id,
              patientName: patient.name || "",
              patientPhone: patient.phone || "",
              createdAt: new Date().toISOString(),
            })
          }
        />
      )}

      {editProfileOpen && (
        <PatientFormModal
          mode="edit"
          initial={patient}
          onClose={() => setEditProfileOpen(false)}
          onSave={handleSaveProfile}
        />
      )}
    </>
  );
}
