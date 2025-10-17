// src/pages/Settings.jsx
import { useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Menu } from "lucide-react";
import Sidebar from "../components/Sidebar";
import PanelLoader from "../components/PanelLoader";
import LabShortcuts from "../components/LabShortcuts";
import SeedClinicButton from "../dev/SeedClinicButton";

const SettingsUserProfile = lazy(() =>
  import("../components/SettingsUserProfile")
);
const SettingsClinic = lazy(() => import("../components/SettingsClinic"));
const SettingsIntegrations = lazy(() =>
  import("../components/SettingsIntegrations")
);
const SettingsShortcuts = lazy(() => import("../components/SettingsShortcuts"));

const TAB_ITEMS = [
  ["user", "User Profile"],
  ["clinic", "Clinic Settings"],
  ["integrations", "Integrations"],
  ["shortcuts", "Shortcuts"],
  ["labs", "Labs"],
];

export default function Settings() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Persist selected tab
  const initialTab = useMemo(
    () => localStorage.getItem("settingsTab") || "user",
    []
  );
  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    localStorage.setItem("settingsTab", tab);
  }, [tab]);

  // Measure header for sticky mobile tabs
  const headerRef = useRef(null);
  const [headerH, setHeaderH] = useState(56);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => {
      const computedStyle = window.getComputedStyle(el);
      const height = el.getBoundingClientRect().height; // Use getBoundingClientRect for precise height
      const paddingTop = parseFloat(computedStyle.paddingTop) || 0;
      const paddingBottom = parseFloat(computedStyle.paddingBottom) || 0;
      const borderTop = parseFloat(computedStyle.borderTopWidth) || 0;
      const borderBottom = parseFloat(computedStyle.borderBottomWidth) || 0;
      setHeaderH(
        height + paddingTop + paddingBottom + borderTop + borderBottom
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const logout = () => {
    localStorage.removeItem("loggedIn");
    window.location.href = "/login";
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <Sidebar
        onLogout={logout}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={() => setSidebarOpen(false)}
      />

      {/* Page */}
      <div className="flex-1 min-w-0 flex flex-col md:ml-60 min-h-screen">
        {/* Top bar */}
        <header
          ref={headerRef}
          className="flex items-center justify-between border-b bg-white px-3 sm:px-6 py-3 sm:py-4 sticky top-0 z-20"
        >
          <div className="flex items-center gap-2">
            <button
              className="md:hidden h-9 w-9 mr-1 grid place-items-center rounded hover:bg-gray-100"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <h1 className="text-base sm:text-lg font-medium">Settings</h1>
          </div>
          <div className="hidden sm:grid h-8 w-8 rounded-full bg-gray-800 text-white place-items-center text-xs">
            DR
          </div>
        </header>

        {/* Main */}
        <main className="px-3 sm:px-6 pt-0 pb-6 m-0 p-0">
          <div className="mx-auto w-full max-w-none md:max-w-[1120px] mt-0">
            {/* UPDATED: Added padding above and below Settings heading */}
            <div className="mb-2 sm:mb-5 pt-4 sm:pt-6 pb-2 sm:pb-4">
              <h2 className="text-base sm:text-lg font-semibold leading-tight">
                Settings
              </h2>
              <p className="text-sm text-gray-500">
                Manage your clinic settings and preferences
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <Tabs.Root
                value={tab}
                onValueChange={setTab}
                className="flex flex-col md:flex-row w-full min-w-0"
              >
                {/* Mobile: sticky horizontal tabs */}
                <div
                  className="md:hidden sticky z-10 bg-white/95 border-b backdrop-blur"
                  style={{
                    top: `${headerH}px`,
                    transform: "translateY(-200%)",
                  }} // Use transform to adjust position
                >
                  <Tabs.List className="flex gap-2 overflow-x-auto px-2 py-0 no-scrollbar">
                    {TAB_ITEMS.map(([val, label]) => (
                      <Tabs.Trigger
                        key={val}
                        value={val}
                        className="shrink-0 whitespace-nowrap data-[state=active]:bg-black data-[state=active]:text-white px-3 py-2 rounded-md hover:bg-gray-100 text-sm"
                      >
                        {label}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                </div>

                {/* Desktop: left vertical menu */}
                <div className="hidden md:block w-56 border-r p-2">
                  <Tabs.List className="flex flex-col gap-1">
                    <Tabs.Trigger
                      value="user"
                      className="data-[state=active]:bg-black data-[state=active]:text-white text-left w-full px-3 py-2 rounded-md hover:bg-gray-100 text-sm flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                          clipRule="evenodd"
                        />
                      </svg>
                      User Profile
                    </Tabs.Trigger>

                    <Tabs.Trigger
                      value="clinic"
                      className="data-[state=active]:bg-black data-[state=active]:text-white text-left w-full px-3 py-2 rounded-md hover:bg-gray-100 text-sm flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 6a2 2 0 114 0 2 2 0 01-4 0zm8 0a2 2 0 114 0 2 2 0 01-4 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Clinic Settings
                    </Tabs.Trigger>

                    <Tabs.Trigger
                      value="integrations"
                      className="data-[state=active]:bg-black data-[state=active]:text-white text-left w-full px-3 py-2 rounded-md hover:bg-gray-100 text-sm flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                      </svg>
                      Integrations
                    </Tabs.Trigger>

                    <Tabs.Trigger
                      value="shortcuts"
                      className="data-[state=active]:bg-black data-[state=active]:text-white text-left w-full px-3 py-2 rounded-md hover:bg-gray-100 text-sm flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Shortcuts
                    </Tabs.Trigger>

                    <Tabs.Trigger
                      value="labs"
                      className="data-[state=active]:bg-black data-[state=active]:text-white text-left w-full px-3 py-2 rounded-md hover:bg-gray-100 text-sm flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                      >
                        <path d="M9 3h6v2h-1v4.59l4.7 6.56A3 3 0 0 1 15.06 21H8.94a3 3 0 0 1-2.64-4.85L11 9.59V5H9V3zm2.5 7.2l-4.37 6.11A1 1 0 0 0 8.94 19h6.12a1 1 0 0 0 .81-1.69L11.5 10.2z" />
                      </svg>
                      Labs
                    </Tabs.Trigger>
                  </Tabs.List>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 overflow-hidden">
                  <Tabs.Content value="user" className="h-full">
                    <div className="px-4 py-4 sm:p-6 h-full">
                      <Suspense
                        fallback={<PanelLoader label="Loading profile…" />}
                      >
                        <div className="[&>*:first-child]:!mt-0 [&_h1]:!mt-0 [&_h2]:!mt-0 [&_h3]:!mt-0">
                          <SettingsUserProfile />
                        </div>
                      </Suspense>
                    </div>
                  </Tabs.Content>

                  <Tabs.Content value="clinic" className="h-full">
                    <div className="px-4 py-4 sm:p-6 h-full">
                      <Suspense
                        fallback={
                          <PanelLoader label="Loading clinic settings…" />
                        }
                      >
                        <div className="[&>*:first-child]:!mt-0 [&_h1]:!mt-0 [&_h2]:!mt-0 [&_h3]:!mt-0">
                          <SettingsClinic />
                        </div>
                      </Suspense>
                    </div>
                  </Tabs.Content>

                  <Tabs.Content value="integrations" className="h-full">
                    <div className="px-4 py-4 sm:p-6 h-full">
                      <Suspense
                        fallback={<PanelLoader label="Loading integrations…" />}
                      >
                        <div className="[&>*:first-child]:!mt-0 [&_h1]:!mt-0 [&_h2]:!mt-0 [&_h3]:!mt-0">
                          <SettingsIntegrations />
                        </div>
                      </Suspense>
                    </div>
                  </Tabs.Content>

                  <Tabs.Content value="shortcuts" className="h-full">
                    <div className="px-4 py-4 sm:p-6 h-full">
                      <Suspense
                        fallback={<PanelLoader label="Loading shortcuts…" />}
                      >
                        <div className="[&>*:first-child]:!mt-0 [&_h1]:!mt-0 [&_h2]:!mt-0 [&_h3]:!mt-0">
                          <SettingsShortcuts />
                        </div>
                      </Suspense>
                    </div>
                  </Tabs.Content>

                  <Tabs.Content value="labs" className="h-full">
                    <div className="px-4 py-4 sm:p-6 h-full">
                      <div className="[&>*:first-child]:!mt-0 [&_h1]:!mt-0 [&_h2]:!mt-0 [&_h3]:!mt-0">
                        <LabShortcuts />
                      </div>
                    </div>
                  </Tabs.Content>
                </div>
              </Tabs.Root>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
