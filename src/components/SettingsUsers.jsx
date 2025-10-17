// src/components/SettingsUsers.jsx
import * as Tooltip from "@radix-ui/react-tooltip";
import { Pencil, Trash2, LogIn } from "lucide-react";

export default function SettingsUsers() {
  return (
    <Tooltip.TooltipProvider>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">User Management</h3>
          <button className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50">
            + Add User
          </button>
        </div>

        <div className="rounded-lg border border-gray-200 overflow-hidden">
          <div className="grid grid-cols-[1fr_120px_120px_160px_100px] px-4 py-2 bg-gray-50 text-[12px] text-gray-500 border-b">
            <div>User</div>
            <div>Role</div>
            <div>Status</div>
            <div>Last Login</div>
            <div>Actions</div>
          </div>

          <ul className="divide-y text-sm">
            {[
              {
                initials: "DR",
                name: "Dr. Ramalakshmi",
                email: "dr@ramaclinic.com",
                phone: "+91 9876543210",
                role: "Admin",
                status: "Active",
                last: "2024-01-08 09:30",
              },
              {
                initials: "NP",
                name: "Nurse Priya",
                email: "priya@clinic.com",
                phone: "+91 9876543211",
                role: "Staff",
                status: "Active",
                last: "2024-01-08 08:45",
              },
            ].map((u, i) => (
              <li
                key={i}
                className="grid grid-cols-[1fr_120px_120px_160px_100px] items-center px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-gray-100 border grid place-items-center text-xs">
                    {u.initials}
                  </div>
                  <div>
                    <div className="font-medium">{u.name}</div>
                    <div className="text-[11px] text-gray-500">{u.email}</div>
                    <div className="text-[11px] text-gray-500">{u.phone}</div>
                  </div>
                </div>
                <div>{u.role}</div>
                <div>
                  <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] bg-green-50 text-green-700 border-green-200">
                    {u.status}
                  </span>
                </div>
                <div className="text-gray-700">{u.last}</div>
                <div className="flex items-center gap-2">
                  <Icon label="Impersonate">
                    <LogIn size={16} />
                  </Icon>
                  <Icon label="Edit">
                    <Pencil size={16} />
                  </Icon>
                  <Icon label="Delete" danger>
                    <Trash2 size={16} />
                  </Icon>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Role permissions (static) */}
        <div className="rounded-lg border border-gray-200 p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <div className="font-medium mb-2">Role Permissions</div>
              <div className="text-gray-700 font-medium mb-1">
                Administrator
              </div>
              <ul className="text-[13px] text-gray-600 space-y-1">
                <li>✓ Full system access</li>
                <li>✓ User management</li>
                <li>✓ System configuration</li>
                <li>✓ All patient operations</li>
                <li>✓ Financial reports</li>
              </ul>
            </div>
            <div>
              <div className="invisible md:visible font-medium mb-2">_</div>
              <div className="text-gray-700 font-medium mb-1">Staff</div>
              <ul className="text-[13px] text-gray-600 space-y-1">
                <li>✓ View and edit patients</li>
                <li>✓ Record treatments</li>
                <li>✓ Process payments</li>
                <li>✓ User management</li>
                <li>✕ System settings</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </Tooltip.TooltipProvider>
  );
}

function Icon({ children, label, danger }) {
  return (
    <Tooltip.Root delayDuration={120}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className={`h-8 w-8 grid place-items-center rounded hover:bg-gray-100 ${
            danger ? "text-rose-600 hover:bg-rose-50" : "text-gray-700"
          }`}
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
