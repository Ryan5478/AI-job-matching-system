import React from "react";
import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import UserPage from "./pages/UserPage";
import EmployerPage from "./pages/EmployerPage";
import AdminPage from "./pages/AdminPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ProtectedRoute from "./components/ProtectedRoute";

function Home() {
  return (
    <div style={{ padding: 40 }}>
      <h1>Global Job Matching System</h1>
      <p>Select a portal.</p>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Link to="/login">Login</Link>
        <Link to="/register">Register</Link>
        <Link to="/user">Candidate</Link>
        <Link to="/employer">Employer</Link>
        <Link to="/admin">Admin</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/user"
          element={
            <ProtectedRoute allowedRoles={["candidate"]}>
              <UserPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/employer"
          element={
            <ProtectedRoute allowedRoles={["employer"]}>
              <EmployerPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </Router>
  );
}