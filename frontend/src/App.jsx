import { useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import EmployeeDashboard from "./pages/EmployeeDashboard";
import SupportDashboard from "./pages/SupportDashboard";
import ManagerDashboard from "./pages/ManagerDashboard";
import SupportTeam from "./pages/SupportTeam";

import "./App.css";

import "./ressolve-theme-preview.css";


function App() {

  const [role, setRole] = useState(
    localStorage.getItem("role")
  );


  // =====================================================
  // LOGIN
  // =====================================================

  const handleLogin = (userRole) => {
    setRole(userRole);
  };


  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = () => {

    localStorage.removeItem("access_token");
    localStorage.removeItem("role");
    localStorage.removeItem("user_id");
    localStorage.removeItem("username");
    localStorage.removeItem("name");
    localStorage.removeItem("professional_role_id");
    localStorage.removeItem("professional_role");

    setRole(null);
  };


  // =====================================================
  // NOT LOGGED IN
  // =====================================================

  if (!role) {

    return (
      <Login
        onLogin={handleLogin}
      />
    );

  }


  // =====================================================
  // APPLICATION
  // =====================================================

  return (

    <BrowserRouter>

      <Routes>

        {/* =================================================
            ADMIN
        ================================================= */}

        <Route
          path="/admin"
          element={
            role === "Admin" ? (
              <AdminDashboard
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />


        {/* =================================================
            EMPLOYEE
        ================================================= */}

        <Route
          path="/employee"
          element={
            role === "Employee" ? (
              <EmployeeDashboard
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />


        {/* =================================================
            SUPPORT STAFF
        ================================================= */}

        <Route
          path="/support"
          element={
            role === "Support Staff" ? (
              <SupportDashboard
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />


        {/* =================================================
            MANAGER
        ================================================= */}

        <Route
          path="/manager"
          element={
            role === "Manager" ? (
              <ManagerDashboard
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />


        {/* =================================================
            SUPPORT TEAM
        ================================================= */}

        <Route
          path="/manager/team"
          element={
            role === "Manager" ? (
              <SupportTeam />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />


        {/* =================================================
            DEFAULT
        ================================================= */}

        <Route
          path="/"
          element={
            role === "Admin" ? (
              <Navigate
                to="/admin"
                replace
              />
            ) : role === "Employee" ? (
              <Navigate
                to="/employee"
                replace
              />
            ) : role === "Support Staff" ? (
              <Navigate
                to="/support"
                replace
              />
            ) : role === "Manager" ? (
              <Navigate
                to="/manager"
                replace
              />
            ) : (
              <Navigate
                to="/"
                replace
              />
            )
          }
        />


        {/* =================================================
            UNKNOWN PAGE
        ================================================= */}

        <Route
          path="*"
          element={
            <Navigate
              to="/"
              replace
            />
          }
        />

      </Routes>

    </BrowserRouter>

  );
}

export default App;