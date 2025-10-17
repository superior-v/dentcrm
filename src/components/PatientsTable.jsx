// src/components/PatientsTable.jsx
import { useNavigate } from "react-router-dom";
import actions1 from "../assets/actions1.png";
import actions2 from "../assets/actions2.png";
import actions3 from "../assets/actions3.png";
import contact1 from "../assets/contact1.png"; // phone
import contact2 from "../assets/contact2.png"; // email
import Spinner from "./Spinner";

/**
 * Expects `unreadCounts` as: { [patientId]: numberOfUnreadReplies }
 * We intentionally IGNORE any legacy total replies.
 */
export default function PatientsTable({
  patients,
  loading = false,
  unreadCounts = {}, // { patientId: unreadReplies }
  onView,
  onEdit,
  onDelete,
}) {
  const navigate = useNavigate();

  const getUnread = (id) =>
    typeof unreadCounts?.[id] === "number" ? unreadCounts[id] : 0;

  const formatBalance = (balance) => {
    const n = Number(balance);
    return Number.isFinite(n) ? n.toLocaleString("en-IN") : "0";
  };

  const hasPositiveBalance = (balance) => Number(balance) > 0;

  const formatLastVisit = (lastVisit) => {
    if (!lastVisit) return "—";
    try {
      const d = new Date(lastVisit);
      if (!isNaN(d)) return d.toLocaleDateString("en-IN");
    } catch {}
    return lastVisit;
  };

  return (
    <>
      {/* Mobile — cards */}
      <ul className="md:hidden space-y-3" aria-busy={loading}>
        {loading ? (
          <li className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-center">
              <Spinner size={28} />
            </div>
          </li>
        ) : patients?.length ? (
          patients.map((p, idx) => {
            const unread = getUnread(p.id);
            return (
              <li
                key={p.id || idx}
                role="button"
                tabIndex={0}
                onClick={() =>
                  onView ? onView(p) : navigate(`/patients/${p.id || idx}`)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ")
                    onView ? onView(p) : navigate(`/patients/${p.id || idx}`);
                }}
                className="rounded-xl border border-gray-200 bg-white p-3 hover:shadow-sm transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-9 w-9 shrink-0 rounded-full bg-gray-200 text-gray-700 text-xs grid place-items-center font-semibold">
                      {p.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 flex items-center gap-1 min-w-0">
                        <span className="truncate">{p.name}</span>
                        {unread > 0 && (
                          <span
                            className="shrink-0 ml-1 inline-flex items-center rounded-full bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 text-[11px]"
                            title={`${unread} unread ${
                              unread === 1 ? "reply" : "replies"
                            }`}
                          >
                            {unread}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 space-y-1 text-sm text-gray-700">
                        <div className="flex items-center gap-1 break-all">
                          <img src={contact1} alt="" className="w-3.5 h-3.5" />
                          <span className="text-[13px]">{p.phone}</span>
                        </div>
                        <div className="flex items-center gap-1 break-all">
                          <img src={contact2} alt="" className="w-3.5 h-3.5" />
                          <span className="text-[13px]">{p.email}</span>
                        </div>
                        <div className="text-[12px] text-gray-500">
                          Last visit {formatLastVisit(p.lastVisit)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex flex-col items-end gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="text-right">
                      <div className="text-[11px] text-gray-500 leading-4">
                        Balance
                      </div>
                      <div
                        className={`text-[13px] font-semibold ${
                          hasPositiveBalance(p.balance)
                            ? "text-rose-600"
                            : "text-gray-700"
                        }`}
                      >
                        ₹{formatBalance(p.balance)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        title="View"
                        className="p-1 rounded hover:bg-gray-100"
                        onClick={() => onView?.(p)}
                      >
                        <img src={actions1} alt="view" className="w-5 h-5" />
                      </button>
                      <button
                        title="Edit"
                        className="p-1 rounded hover:bg-gray-100"
                        onClick={() => onEdit?.(p)}
                      >
                        <img src={actions2} alt="edit" className="w-5 h-5" />
                      </button>
                      <button
                        title="Delete"
                        className="p-1 rounded hover:bg-gray-100"
                        onClick={() => onDelete?.(p)}
                      >
                        <img src={actions3} alt="delete" className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })
        ) : (
          <li className="text-center text-gray-500 py-6">No patients found</li>
        )}
      </ul>

      {/* Desktop — table */}
      <div className="hidden md:block overflow-x-auto bg-white border border-gray-200 rounded-lg">
        <table className="min-w-full text-sm" aria-busy={loading}>
          <thead className="bg-gray-50 text-gray-600 font-medium">
            <tr>
              <th className="px-4 py-2 text-left">Patient</th>
              <th className="px-4 py-2 text-left">Contact</th>
              <th className="px-4 py-2 text-left">Last Visit</th>
              <th className="px-4 py-2 text-left">Balance</th>
              <th className="px-4 py-2 text-left">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-16">
                  <div className="flex items-center justify-center">
                    <Spinner size={28} />
                  </div>
                </td>
              </tr>
            ) : patients?.length ? (
              patients.map((p, idx) => {
                const unread = getUnread(p.id);
                return (
                  <tr
                    key={p.id || idx}
                    className="hover:bg-gray-100 cursor-pointer"
                    tabIndex={0}
                    onClick={() => (onView ? onView(p) : null)}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && onView)
                        onView(p);
                    }}
                  >
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-gray-200 text-gray-700 text-xs grid place-items-center font-medium">
                          {p.initials}
                        </div>
                        <span className="text-gray-900">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-gray-700">
                      <div className="flex items-center break-all">
                        <img
                          src={contact1}
                          alt="Phone"
                          className="w-4 h-4 mr-1"
                        />
                        {p.phone}
                      </div>
                      <div className="flex items-center break-all">
                        <img
                          src={contact2}
                          alt="Email"
                          className="w-4 h-4 mr-1"
                        />
                        {p.email}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      {formatLastVisit(p.lastVisit)}
                    </td>
                    <td
                      className={`px-4 py-2 font-medium ${
                        hasPositiveBalance(p.balance)
                          ? "text-rose-600"
                          : "text-gray-700"
                      }`}
                    >
                      ₹{formatBalance(p.balance)}
                    </td>
                    <td
                      className="px-4 py-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          title="View"
                          tabIndex={-1}
                          onClick={() => onView?.(p)}
                        >
                          <img src={actions1} alt="View" className="w-5 h-5" />
                        </button>
                        <button
                          title="Edit"
                          tabIndex={-1}
                          onClick={() => onEdit?.(p)}
                        >
                          <img src={actions2} alt="Edit" className="w-5 h-5" />
                        </button>
                        <button
                          title="Delete"
                          tabIndex={-1}
                          onClick={() => onDelete?.(p)}
                        >
                          <img
                            src={actions3}
                            alt="Delete"
                            className="w-5 h-5"
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5} className="text-center text-gray-500 py-6">
                  No patients found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
