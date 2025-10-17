// src/components/Sidebar.jsx
import { useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { X } from "lucide-react";

import PatientsIcon from "../assets/patients.svg";
import PaymentsIcon from "../assets/payment.svg";
import SettingsIcon from "../assets/settings.svg";

/**
 * Sidebar
 * - Desktop (md+): fixed left rail
 * - Mobile: hidden by default; shows as slide-in drawer when `open` is true
 *
 * Props:
 *  - open?: boolean         // controls mobile drawer visibility
 *  - onClose?: () => void   // close handler for mobile drawer (backdrop / X / nav click)
 *  - onLogout?: () => void
 *  - onNavigate?: () => void // optional extra handler after any navigation
 *  - className?: string
 */
export default function Sidebar({
  open = false,
  onClose = () => {},
  onLogout,
  onNavigate,
  className = "",
}) {
  const navigate = useNavigate();

  // lock scroll on mobile when drawer is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // styles
  const baseItem =
    "flex items-center gap-2 px-3 py-2 rounded-md text-sm transition";
  const activeItem = "bg-gray-100 font-medium text-gray-900";
  const idleItem = "text-gray-700 hover:bg-gray-100";

  // shared nav/content
  const Brand = (
    <div
      className="h-16 px-4 flex items-center gap-2 border-b border-gray-200 cursor-pointer"
      onClick={() => {
        navigate("/patients");
        onNavigate?.();
        onClose?.();
      }}
    >
      <div className="h-8 w-8 rounded-full bg-black text-white text-xs grid place-items-center font-semibold">
        JDC
      </div>
      <div>
        <div className="text-sm font-medium">Jaya Dental Clinic</div>
        <div className="text-xs text-gray-500">Admin access</div>
      </div>
    </div>
  );

  const Links = (
    <nav className="flex-1 p-2 space-y-1">
      <NavLink
        to="/patients"
        className={({ isActive }) =>
          `${baseItem} ${isActive ? activeItem : idleItem}`
        }
        onClick={() => {
          onNavigate?.();
          onClose?.();
        }}
      >
        <img src={PatientsIcon} alt="" className="w-4 h-4" />
        Patients &amp; Consent
      </NavLink>

      <NavLink
        to="/payments"
        className={({ isActive }) =>
          `${baseItem} ${isActive ? activeItem : idleItem}`
        }
        onClick={() => {
          onNavigate?.();
          onClose?.();
        }}
      >
        <img src={PaymentsIcon} alt="" className="w-4 h-4" />
        Payments
      </NavLink>

      <NavLink
        to="/settings"
        className={({ isActive }) =>
          `${baseItem} ${isActive ? activeItem : idleItem}`
        }
        onClick={() => {
          onNavigate?.();
          onClose?.();
        }}
      >
        <img src={SettingsIcon} alt="" className="w-4 h-4" />
        Settings
      </NavLink>
    </nav>
  );

  const Logout = (
    <button
      onClick={() => {
        onLogout?.();
        onNavigate?.();
        onClose?.();
      }}
      className="text-left w-full p-2 border-t text-xs text-gray-500 hover:bg-gray-100"
    >
      &larr; Logout
    </button>
  );

  return (
    <>
      {/* Desktop fixed rail */}
      <aside
        className={`hidden md:flex fixed left-0 top-0 bottom-0 w-60 bg-white border-r border-gray-200 z-30 ${className}`}
      >
        <div className="flex flex-col h-full w-full">
          {Brand}
          {Links}
          {Logout}
        </div>
      </aside>

      {/* Mobile drawer */}
      <div
        className={`md:hidden ${
          open ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        {/* Backdrop */}
        <div
          onClick={onClose}
          className={`fixed inset-0 z-40 bg-black/40 transition-opacity ${
            open ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden={!open}
        />
        {/* Panel */}
        <aside
          role="dialog"
          aria-modal="true"
          className={`fixed z-50 left-0 top-0 bottom-0 w-64 bg-white border-r shadow-xl transform transition-transform ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Drawer header (close) */}
          <div className="h-12 border-b px-4 flex items-center justify-between">
            <div className="text-sm font-semibold">Menu</div>
            <button
              onClick={onClose}
              className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-col h-[calc(100%-3rem)]">
            {/* Use the same content but with the drawer header above */}
            {Brand}
            {Links}
            {Logout}
          </div>
        </aside>
      </div>
    </>
  );
}
