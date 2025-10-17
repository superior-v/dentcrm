// src/App.jsx
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import PatientsConsent from "./pages/PatientsConsent";
import PatientDetail from "./pages/PatientDetail";
import PaymentPage from "./pages/PaymentPage";
import Settings from "./pages/Settings"; // ✅ Settings page

/* -------------------- Auth helpers -------------------- */

function PrivateRoute({ children }) {
  const isLoggedIn = localStorage.getItem("loggedIn") === "true";
  return isLoggedIn ? children : <Navigate to="/login" replace />;
}

function Logout({ onLogout }) {
  const navigate = useNavigate();
  useEffect(() => {
    onLogout();
    navigate("/login", { replace: true });
  }, [onLogout, navigate]);
  return null;
}

/* -------------------- Fallback -------------------- */

function NotFound() {
  const location = useLocation();
  return (
    <div className="p-10 text-center">
      <h1 className="text-2xl font-bold mb-4">404 - Page Not Found</h1>
      <p className="text-gray-500">
        No match for <code>{location.pathname}</code>
      </p>
    </div>
  );
}

/* -------------------- App -------------------- */

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);

  // initialize auth state once
  useEffect(() => {
    setLoggedIn(localStorage.getItem("loggedIn") === "true");
  }, []);

  const handleLogin = () => {
    localStorage.setItem("loggedIn", "true");
    setLoggedIn(true);
  };

  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    setLoggedIn(false);
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Default redirect based on auth */}
        <Route
          path="/"
          element={<Navigate to={loggedIn ? "/patients" : "/login"} replace />}
        />

        {/* Public */}
        <Route
          path="/login"
          element={
            <LoginPage
              onLogin={handleLogin}
              onEmailPasswordSignIn={async ({ email, password, remember }) => {
                // hook in your real auth here if needed
                console.log({ email, password, remember });
                localStorage.setItem("loggedIn", "true");
                handleLogin();
              }}
            />
          }
        />
        <Route path="/logout" element={<Logout onLogout={handleLogout} />} />

        {/* Private */}
        <Route
          path="/patients"
          element={
            <PrivateRoute>
              <PatientsConsent />
            </PrivateRoute>
          }
        />
        <Route
          path="/patients/:id"
          element={
            <PrivateRoute>
              <PatientDetail />
            </PrivateRoute>
          }
        />
        <Route
          path="/payments"
          element={
            <PrivateRoute>
              <PaymentPage />
            </PrivateRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <PrivateRoute>
              <Settings />
            </PrivateRoute>
          }
        />

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
