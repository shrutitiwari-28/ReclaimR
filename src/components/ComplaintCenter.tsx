import type { EscalationLevel, LocaleCode } from "../engine/complaintLetter.ts";
import { IconDocument, IconEdit } from "./Icons";

interface ComplaintCenterProps {
  locale: LocaleCode;
  level: EscalationLevel;
  subject: string;
  body: string;
  onChangeLocale: (loc: LocaleCode) => void;
  onChangeLevel: (lvl: EscalationLevel) => void;
  onEditLetterDetails: () => void;
  onDownloadPdf: () => void;
  onCopyLetter: () => void;
  onSaveDraft: () => void;
  mailtoUrl: string;
}

export function ComplaintCenter({
  locale,
  level,
  subject,
  body,
  onChangeLocale,
  onChangeLevel,
  onEditLetterDetails,
  onDownloadPdf,
  onCopyLetter,
  onSaveDraft,
  mailtoUrl
}: ComplaintCenterProps) {
  return (
    <section className="panel">
      <div className="no-print">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20 }}>Complaint Letter Center</h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
              {level === "L1_NODAL"
                ? "Level 1 — Send to your bank's Nodal Officer / Grievance Redressal Cell."
                : "Level 2 — Escalate via RBI Complaint Management System (cms.rbi.org.in) or 14448 under RB-IOS, 2026."}
            </p>
          </div>
          <div className="lang-group" aria-label="Letter language">
            {(
              [
                { code: "en", label: "English" },
                { code: "hi", label: "हिन्दी" },
                { code: "mr", label: "मराठी" }
              ] as const
            ).map((item) => (
              <button
                key={item.code}
                type="button"
                className={`lang-btn ${locale === item.code ? "active" : ""}`}
                onClick={() => onChangeLocale(item.code)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, margin: "14px 0", flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${level === "L1_NODAL" ? "btn-primary" : ""}`}
            onClick={() => onChangeLevel("L1_NODAL")}
          >
            Level 1: Bank Nodal Officer
          </button>
          <button
            type="button"
            className={`btn ${level === "L2_OMBUDSMAN" ? "btn-primary" : ""}`}
            onClick={() => onChangeLevel("L2_OMBUDSMAN")}
          >
            Level 2: RBI Ombudsman
          </button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          <button type="button" className="btn" onClick={onEditLetterDetails}>
            <IconEdit size={14} />
            Edit Letter Details
          </button>
          <button type="button" className="btn btn-emerald" onClick={onDownloadPdf}>
            <IconDocument size={14} />
            Download / Print PDF
          </button>
          <button type="button" className="btn" onClick={onCopyLetter}>
            Copy Letter
          </button>
          <button type="button" className="btn" onClick={onSaveDraft}>
            Save Draft
          </button>
          <a className="btn" href={mailtoUrl}>
            Open Email Client
          </a>
        </div>
      </div>

      <article id="printable-complaint-letter" className="letter-sheet">
        <div className="letter-subject-line">
          <strong>Subject:</strong> {subject}
        </div>
        <pre className="letter-body-pre">{body}</pre>
      </article>
    </section>
  );
}
