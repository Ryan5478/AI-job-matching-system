import React, { useEffect, useState } from "react";
import { authFetch, API_BASE } from "../api";

export default function AdminPage() {
  const [status, setStatus] = useState(null);
  const [health, setHealth] = useState(null);
  const [fairness, setFairness] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setMessage("");

      const [statusRes, healthRes, fairnessRes] = await Promise.all([
        authFetch(`${API_BASE}/admin/status`),
        authFetch(`${API_BASE}/health`),
        authFetch(`${API_BASE}/admin/fairness`),
      ]);

      const statusData = await statusRes.json();
      const healthData = await healthRes.json();
      const fairnessData = await fairnessRes.json();

      setStatus(statusData);
      setHealth(healthData);
      setFairness(fairnessData);
    } catch (error) {
      setMessage(error.message || "Failed to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return <div style={styles.page}>Loading admin dashboard...</div>;
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.title}>Admin Dashboard</h1>

        {message && <p style={styles.error}>{message}</p>}

        {!message && (
          <>
            <div style={styles.grid}>
              <div style={styles.card}>
                <h3 style={styles.cardTitle}>System Status</h3>
                <p><strong>System:</strong> {status?.system_status || "-"}</p>
                <p><strong>Jobs Loaded:</strong> {status?.jobs_loaded ?? "-"}</p>
                <p><strong>Candidates Loaded:</strong> {status?.candidates_loaded ?? "-"}</p>
                <p><strong>FAISS Ready:</strong> {String(status?.faiss_ready)}</p>
                <p><strong>Siamese Ready:</strong> {String(status?.siamese_ready)}</p>
              </div>

              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Health</h3>
                <p><strong>Status:</strong> {health?.status || "-"}</p>
                <p><strong>Jobs:</strong> {health?.jobs_loaded ?? "-"}</p>
                <p><strong>Candidates:</strong> {health?.candidates_loaded ?? "-"}</p>
                <p><strong>FAISS Ready:</strong> {String(health?.faiss_ready)}</p>
              </div>

              <div style={styles.card}>
                <h3 style={styles.cardTitle}>Fairness Summary</h3>
                <p>
                  <strong>Demographic Parity Difference:</strong>{" "}
                  {fairness?.summary?.demographic_parity_difference ?? "-"}
                </p>
                <p>
                  <strong>Equal Opportunity Difference:</strong>{" "}
                  {fairness?.summary?.equal_opportunity_difference ?? "-"}
                </p>
                <p>
                  <strong>Fairness Alert:</strong>{" "}
                  {String(fairness?.summary?.fairness_alert)}
                </p>
                <p>
                  <strong>Threshold:</strong>{" "}
                  {fairness?.summary?.threshold ?? "-"}
                </p>
              </div>
            </div>

            <div style={styles.card}>
              <h3 style={styles.cardTitle}>Group Metrics</h3>
              {fairness?.group_metrics?.length ? (
                fairness.group_metrics.map((item, index) => (
                  <div key={index} style={styles.metricRow}>
                    <strong>{item.group}</strong>
                    <span>Selected: {item.selected}</span>
                    <span>Total: {item.total}</span>
                    <span>Selection Rate: {item.selection_rate}</span>
                    <span>TPR: {item.true_positive_rate}</span>
                  </div>
                ))
              ) : (
                <p>No fairness data available.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f3f4f6",
    padding: "30px",
  },
  container: {
    maxWidth: "1200px",
    margin: "0 auto",
  },
  title: {
    color: "#111827",
    marginBottom: "20px",
  },
  error: {
    color: "#b91c1c",
    background: "#fee2e2",
    border: "1px solid #fecaca",
    padding: "12px",
    borderRadius: "10px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "16px",
  },
  card: {
    background: "#fff",
    borderRadius: "14px",
    padding: "18px",
    boxShadow: "0 8px 20px rgba(0,0,0,0.06)",
    marginBottom: "16px",
  },
  cardTitle: {
    marginTop: 0,
    color: "#111827",
  },
  metricRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    padding: "10px 0",
    borderBottom: "1px solid #e5e7eb",
  },
};