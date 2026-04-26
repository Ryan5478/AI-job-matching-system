import React, { useState } from "react";
import { authFetch, API_BASE } from "../api";

export default function UserPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [summary, setSummary] = useState("");
  const [resumeFile, setResumeFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [candidateId, setCandidateId] = useState(null);
  const [skills, setSkills] = useState([]);
  const [results, setResults] = useState([]);
  const [adviceSummary, setAdviceSummary] = useState("");
  const [resumeAdvice, setResumeAdvice] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!fullName.trim() || !email.trim() || !resumeFile) {
      setMessage("Please enter full name, email, and upload a resume file.");
      return;
    }

    try {
      setLoading(true);
      setMessage("Uploading resume and finding best jobs...");
      setResults([]);
      setSkills([]);
      setCandidateId(null);
      setAdviceSummary("");
      setResumeAdvice(null);

      const formData = new FormData();
      formData.append("full_name", fullName);
      formData.append("email", email);
      formData.append("phone", phone);
      formData.append("summary", summary);
      formData.append("resume", resumeFile);

      const response = await authFetch(`${API_BASE}/candidates/upload-resume`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to upload resume.");
      }

      setCandidateId(data.candidate_id || null);
      setSkills(data.extracted_skills || []);
      setResults(data.recommendations || []);
      setAdviceSummary(data.advice_summary || "");
      setResumeAdvice(data.resume_advice || null);
      setMessage(data.message || "Resume uploaded successfully.");
    } catch (error) {
      setMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.title}>Candidate Job Matcher</h1>
        <p style={styles.subtitle}>
          Upload your resume and get AI-powered job recommendations plus career advice.
        </p>

        <form onSubmit={handleSubmit} style={styles.form}>
          <div style={styles.grid}>
            <div>
              <label style={styles.label}>Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                style={styles.input}
                placeholder="Enter full name"
              />
            </div>

            <div>
              <label style={styles.label}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={styles.input}
                placeholder="Enter email"
              />
            </div>

            <div>
              <label style={styles.label}>Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={styles.input}
                placeholder="Enter phone number"
              />
            </div>

            <div>
              <label style={styles.label}>Resume File</label>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                style={styles.input}
              />
            </div>
          </div>

          <div>
            <label style={styles.label}>Professional Summary</label>
            <textarea
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              style={styles.textarea}
              placeholder="Short summary about your experience"
            />
          </div>

          <button type="submit" style={styles.primaryButton} disabled={loading}>
            {loading ? "Processing..." : "Upload Resume & Get Jobs"}
          </button>
        </form>

        {message && <p style={styles.message}>{message}</p>}

        {candidateId && (
          <div style={styles.infoBox}>
            <strong>Candidate ID:</strong> {candidateId}
          </div>
        )}

        {adviceSummary && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>AI Career Direction</h2>
            <div style={styles.card}>
              <p>{adviceSummary}</p>
            </div>
          </div>
        )}

        {resumeAdvice && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>AI Resume Advice</h2>
            <div style={styles.card}>
              <p><strong>Experience Level:</strong> {resumeAdvice.experience_level}</p>
              <p><strong>Profile Summary:</strong> {resumeAdvice.profile_summary}</p>

              <p style={styles.matchingTitle}>Best Fit Roles</p>
              <div style={styles.skillWrap}>
                {(resumeAdvice.best_fit_roles || []).map((role, index) => (
                  <span key={index} style={styles.skillTag}>{role}</span>
                ))}
              </div>

              <p style={styles.matchingTitle}>Best Fit Industries</p>
              <div style={styles.skillWrap}>
                {(resumeAdvice.best_fit_industries || []).map((item, index) => (
                  <span key={index} style={styles.skillTag}>{item}</span>
                ))}
              </div>

              <p style={styles.matchingTitle}>Strongest Skills</p>
              <div style={styles.skillWrap}>
                {(resumeAdvice.strongest_skills || []).map((skill, index) => (
                  <span key={index} style={styles.skillTag}>{skill}</span>
                ))}
              </div>

              <p style={styles.matchingTitle}>Missing Skills</p>
              <div style={styles.skillWrap}>
                {(resumeAdvice.missing_skills || []).map((skill, index) => (
                  <span key={index} style={styles.matchTag}>{skill}</span>
                ))}
              </div>

              <p style={styles.matchingTitle}>Improvement Advice</p>
              <ul>
                {(resumeAdvice.improvement_advice || []).map((tip, index) => (
                  <li key={index}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {skills.length > 0 && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>Extracted Skills</h2>
            <div style={styles.skillWrap}>
              {skills.map((skill, index) => (
                <span key={index} style={styles.skillTag}>
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {results.length > 0 && (
          <div style={styles.section}>
            <h2 style={styles.sectionTitle}>Recommended Jobs</h2>

            {results.map((job, index) => (
              <div key={index} style={styles.card}>
                <div style={styles.cardHeader}>
                  <div>
                    <h3 style={styles.cardTitle}>{job.job_title}</h3>
                    <p style={styles.cardSubTitle}>
                      {job.company || "Unknown Company"} • {job.industry || "General"}
                    </p>
                  </div>
                  <div style={styles.scoreBadge}>
                    {(Number(job.score || 0) * 100).toFixed(1)}%
                  </div>
                </div>

                <p style={styles.description}>{job.description}</p>

                <div style={styles.metaRow}>
                  <span><strong>Base Score:</strong> {job.base_score ?? "-"}</span>
                  <span><strong>Reranker:</strong> {job.reranker_score ?? "-"}</span>
                  <span><strong>Semantic:</strong> {job.semantic_score ?? "-"}</span>
                  <span><strong>Skill Score:</strong> {job.skill_score ?? "-"}</span>
                </div>

                {job.matching_skills?.length > 0 && (
                  <>
                    <p style={styles.matchingTitle}>Matching Skills</p>
                    <div style={styles.skillWrap}>
                      {job.matching_skills.map((skill, skillIndex) => (
                        <span key={skillIndex} style={styles.matchTag}>
                          {skill}
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {job.advice && (
                  <>
                    <p style={styles.matchingTitle}>AI Advice</p>
                    <div style={styles.adviceBox}>{job.advice}</div>
                  </>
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
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "16px",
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
    background: "#2563eb",
    color: "#fff",
    border: "none",
    borderRadius: "10px",
    padding: "14px 18px",
    cursor: "pointer",
    fontWeight: "600",
  },
  message: {
    marginTop: "16px",
    color: "#111827",
  },
  infoBox: {
    marginTop: "16px",
    padding: "14px",
    borderRadius: "10px",
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
  },
  section: {
    marginTop: "28px",
  },
  sectionTitle: {
    marginBottom: "14px",
    color: "#111827",
  },
  skillWrap: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  skillTag: {
    background: "#e0f2fe",
    color: "#075985",
    padding: "8px 12px",
    borderRadius: "999px",
    fontSize: "14px",
    fontWeight: "600",
  },
  matchTag: {
    background: "#dcfce7",
    color: "#166534",
    padding: "8px 12px",
    borderRadius: "999px",
    fontSize: "14px",
    fontWeight: "600",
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
  adviceBox: {
    background: "#fef3c7",
    border: "1px solid #fcd34d",
    color: "#92400e",
    borderRadius: "10px",
    padding: "12px",
    marginTop: "8px",
  },
};