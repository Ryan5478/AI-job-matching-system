import React, { useState } from "react";
import { authFetch, API_BASE } from "../api";

export default function EmployerPage() {
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [debugInfo, setDebugInfo] = useState("");
  const [adviceSummary, setAdviceSummary] = useState("");
  const [hiringSummary, setHiringSummary] = useState("");
  const [candidates, setCandidates] = useState([]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!jobTitle.trim() || !jobDescription.trim()) {
      setMessage("Please enter job title and job description.");
      return;
    }

    try {
      setLoading(true);
      setMessage("Finding best candidates...");
      setDebugInfo("");
      setAdviceSummary("");
      setHiringSummary("");
      setCandidates([]);

      const response = await authFetch(`${API_BASE}/best-candidates`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          job_title: jobTitle,
          job_description: jobDescription,
        }),
      });

      const data = await response.json().catch(() => ({}));

      console.log("EMPLOYER RESPONSE STATUS:", response.status);
      console.log("EMPLOYER RESPONSE DATA:", data);

      if (!response.ok) {
        throw new Error(data.detail || `Request failed with status ${response.status}`);
      }

      setCandidates(data.candidates || []);
      setAdviceSummary(data.advice_summary || "");
      setHiringSummary(data.hiring_summary || "");
      setMessage(`Found ${data.candidates_count || 0} ranked candidates.`);
      setDebugInfo(`HTTP ${response.status}`);
    } catch (error) {
      console.error("EMPLOYER FETCH ERROR:", error);
      setMessage(error.message || "Employer request failed.");
      setDebugInfo(String(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.title}>Employer Candidate Search</h1>
        <p style={styles.subtitle}>
          Paste a job description and get ranked candidates from the database.
        </p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div>
            <label style={styles.label}>Job Title</label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              style={styles.input}
              placeholder="e.g. Backend Developer"
            />
          </div>

          <div>
            <label style={styles.label}>Job Description</label>
            <textarea
              rows={8}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              style={styles.textarea}
              placeholder="Paste the full job description here..."
            />
          </div>

          <button type="submit" style={styles.primaryButton} disabled={loading}>
            {loading ? "Searching..." : "Find Best Candidates"}
          </button>
        </form>

        {message && <p style={styles.message}><strong>Message:</strong> {message}</p>}
        {debugInfo && <p style={styles.debug}><strong>Debug:</strong> {debugInfo}</p>}

        {adviceSummary && (
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>AI Screening Advice</h3>
            <p>{adviceSummary}</p>
          </div>
        )}

        {hiringSummary && (
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>AI Hiring Summary</h3>
            <p>{hiringSummary}</p>
          </div>
        )}

        {candidates.length > 0 && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>Top Candidates</h2>

            {candidates.map((candidate, index) => (
              <div key={candidate.id || index} style={styles.card}>
                <div style={styles.cardHeader}>
                  <div>
                    <h3 style={styles.cardTitle}>
                      #{index + 1} {candidate.name}
                    </h3>
                    <p style={styles.cardSubTitle}>{candidate.email}</p>
                  </div>
                  <div style={styles.scoreBadge}>
                    {(Number(candidate.score || 0) * 100).toFixed(1)}%
                  </div>
                </div>

                <p style={styles.description}>
                  {candidate.summary || "No summary available."}
                </p>

                <div style={styles.metaRow}>
                  <span><strong>Distance:</strong> {candidate.distance ?? "-"}</span>
                  <span><strong>Score:</strong> {candidate.score ?? "-"}</span>
                </div>

                {candidate.skills?.length > 0 && (
                  <>
                    <p style={styles.matchingTitle}>Skills</p>
                    <div style={styles.skillWrap}>
                      {candidate.skills.map((skill, skillIndex) => (
                        <span key={skillIndex} style={styles.skillTag}>
                          {skill}
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {candidate.advice && (
                  <>
                    <p style={styles.matchingTitle}>AI Candidate Advice</p>
                    <div style={styles.adviceBox}>{candidate.advice}</div>
                  </>
                )}

                {candidate.employer_review && (
                  <div style={{ marginTop: "16px" }}>
                    <p style={styles.matchingTitle}>Shortlist Decision</p>
                    <p>
                      <strong>Status:</strong> {candidate.employer_review.shortlist_status}
                    </p>
                    <div style={styles.reviewBox}>
                      {candidate.employer_review.shortlist_reason}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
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
    maxWidth: "1100px",
    margin: "0 auto",
    background: "#ffffff",
    borderRadius: "18px",
    padding: "30px",
    boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
  },
  title: {
    marginBottom: "8px",
    color: "#111827",
  },
  subtitle: {
    color: "#6b7280",
    marginBottom: "24px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
  },
  label: {
    display: "block",
    marginBottom: "8px",
    fontWeight: "600",
    color: "#374151",
  },
  input: {
    width: "100%",
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    boxSizing: "border-box",
  },
  textarea: {
    width: "100%",
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    resize: "vertical",
    boxSizing: "border-box",
  },
  primaryButton: {
    background: "#059669",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    padding: "14px 18px",
    cursor: "pointer",
    fontWeight: "600",
    width: "fit-content",
  },
  message: {
    marginTop: "16px",
    color: "#111827",
  },
  debug: {
    marginTop: "8px",
    color: "#92400e",
    background: "#fef3c7",
    padding: "10px",
    borderRadius: "8px",
  },
  section: {
    marginTop: "28px",
  },
  sectionTitle: {
    marginBottom: "14px",
    color: "#111827",
  },
  card: {
    marginTop: "16px",
    border: "1px solid #e5e7eb",
    borderRadius: "14px",
    padding: "18px",
    background: "#fafafa",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    gap: "16px",
    alignItems: "flex-start",
  },
  cardTitle: {
    margin: 0,
    color: "#111827",
  },
  cardSubTitle: {
    marginTop: "6px",
    color: "#6b7280",
  },
  scoreBadge: {
    background: "#111827",
    color: "#fff",
    borderRadius: "999px",
    padding: "10px 14px",
    fontWeight: "700",
    whiteSpace: "nowrap",
  },
  description: {
    marginTop: "14px",
    color: "#374151",
    lineHeight: 1.6,
  },
  metaRow: {
    display: "flex",
    gap: "16px",
    flexWrap: "wrap",
    marginTop: "12px",
    color: "#374151",
    fontSize: "14px",
  },
  matchingTitle: {
    marginTop: "14px",
    marginBottom: "10px",
    fontWeight: "700",
    color: "#111827",
  },
  skillWrap: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  skillTag: {
    background: "#ede9fe",
    color: "#5b21b6",
    padding: "8px 12px",
    borderRadius: "999px",
    fontSize: "14px",
    fontWeight: "600",
  },
  adviceBox: {
    background: "#ecfccb",
    border: "1px solid #a3e635",
    color: "#365314",
    borderRadius: "10px",
    padding: "12px",
    marginTop: "8px",
  },
  reviewBox: {
    background: "#fef3c7",
    border: "1px solid #fcd34d",
    color: "#92400e",
    borderRadius: "10px",
    padding: "12px",
    marginTop: "8px",
  },
};