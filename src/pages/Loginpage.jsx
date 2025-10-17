import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";
import { useNavigate } from "react-router-dom";
import * as Label from "@radix-ui/react-label";
import * as Checkbox from "@radix-ui/react-checkbox";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Avatar from "@radix-ui/react-avatar";

// Import SVG icons from assets/icons
import EmailIcon from "../assets/icons/email.svg";
import LockIcon from "../assets/icons/lock.svg";
import EyeIcon from "../assets/icons/eye.svg";

export default function LoginPage({
  brand = {
    initials: "JDC",
    name: "Jaya Dental Clinic",
    subtitle: "Admin access",
  },
  onLogin = () => {},
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleEmailPasswordSignIn = async ({ email, password }) => {
    setError("");
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError("Invalid email or password.");
      throw err;
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      await handleEmailPasswordSignIn({ email, password });
      localStorage.setItem("loggedIn", "true");
      onLogin();
      navigate("/patients");
    } catch {}
    setLoading(false);
  };

  const handleForgotPassword = () => {
    alert("Forgot password functionality is not implemented yet.");
  };

  return (
    <Tooltip.TooltipProvider>
      <div className="min-h-screen bg-gray-50">
        <header className="px-6 py-5">
          <div className="flex items-center gap-3">
            <Avatar.Root className="h-8 w-8 rounded-full bg-black grid place-items-center">
              <Avatar.Fallback className="text-[11px] font-semibold text-white">
                {brand.initials}
              </Avatar.Fallback>
            </Avatar.Root>
            <div className="leading-tight">
              <div className="text-sm font-medium text-gray-900">
                {brand.name}
              </div>
              <div className="text-[11px] text-gray-500">{brand.subtitle}</div>
            </div>
          </div>
        </header>

        <main className="px-4">
          <div className="mx-auto max-w-md">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-sm">
              <h1 className="text-xl font-semibold text-gray-900">Login</h1>
              <p className="mt-1 text-sm text-gray-500">
                You get secure access to patients and payments the moment you
                log in
              </p>

              <form onSubmit={submit} className="mt-6 space-y-4">
                {/* Email */}
                <div>
                  <Label.Root
                    htmlFor="email"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Email
                  </Label.Root>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3 flex items-center text-gray-400">
                      <img src={EmailIcon} alt="Email" className="w-4 h-4" />
                    </span>
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 w-full rounded-lg border border-gray-200 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      placeholder="you@clinic.com"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <Label.Root
                      htmlFor="password"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Password
                    </Label.Root>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-xs font-medium text-gray-500 hover:text-gray-700"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3 flex items-center text-gray-400">
                      <img src={LockIcon} alt="Password" className="w-4 h-4" />
                    </span>
                    <input
                      id="password"
                      type={showPass ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 w-full rounded-lg border border-gray-200 pl-9 pr-10 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      placeholder="••••••••"
                    />
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <button
                          type="button"
                          onClick={() => setShowPass(!showPass)}
                          className="absolute inset-y-0 right-2 flex items-center rounded-md p-2 text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={
                            showPass ? "Hide password" : "Show password"
                          }
                        >
                          <img
                            src={EyeIcon}
                            alt={showPass ? "Hide" : "Show"}
                            className="w-4 h-4"
                            style={{
                              filter: showPass
                                ? "grayscale(100%) opacity(0.5)"
                                : "none",
                            }}
                          />
                        </button>
                      </Tooltip.Trigger>
                      <Tooltip.Content
                        sideOffset={6}
                        className="rounded-md bg-black px-2 py-1 text-xs text-white shadow"
                      >
                        {showPass ? "Hide password" : "Show password"}
                      </Tooltip.Content>
                    </Tooltip.Root>
                  </div>
                </div>

                {/* Error Message */}
                {error && (
                  <div className="text-red-500 text-sm mb-2">{error}</div>
                )}

                {/* Remember me */}
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Checkbox.Root
                    id="remember"
                    checked={remember}
                    onCheckedChange={(v) => setRemember(Boolean(v))}
                    className="grid h-4 w-4 place-items-center rounded border border-gray-300 data-[state=checked]:bg-black data-[state=checked]:text-white focus:outline-none focus:ring-2 focus:ring-black/40"
                  >
                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M20 6L9 17l-5-5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </Checkbox.Root>
                  <Label.Root htmlFor="remember">
                    Keep me signed in on this device
                  </Label.Root>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-lg bg-black px-4 text-sm font-medium text-white shadow-sm transition hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-black/40 disabled:opacity-60"
                >
                  {loading ? "Signing in…" : "Sign in"}
                </button>

                <p className="pt-1 text-center text-[11px] text-gray-500">
                  You agree to the{" "}
                  <a
                    href="/terms.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    Terms
                  </a>
                  ,{" "}
                  <a
                    href="/privacy.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    Privacy Policy
                  </a>
                  ,{" "}
                  <a
                    href="/refund.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    Refund &amp; Cancellation
                  </a>
                  , and{" "}
                  <a
                    href="/shipment-delivery.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2"
                  >
                    Shipping &amp; Delivery
                  </a>{" "}
                  when you sign in
                </p>
              </form>
            </div>
          </div>
        </main>
      </div>
    </Tooltip.TooltipProvider>
  );
}
