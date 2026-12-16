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
            <h2 className="section-heading">Complaint Letter Center</h2>
            <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--ink-muted)" }}>
              {level === "L1_NODAL"
                ? "Level 1 — Request investigation & log verification from your bank's Nodal Officer / Grievance Redressal Cell."
                : "Level 2 — Draft for RBI Complaint Management System (cms.rbi.org.in) or 14448 under RB-IOS, 2026 (subject to prerequisites)."}
            </p>
          </div>
          <div className="lang-group" role="group" aria-label="Letter language">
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
                aria-pressed={locale === item.code}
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

        {level === "L2_OMBUDSMAN" && (
          <div className="notice-banner warn" role="note">
            <strong>RB-IOS Prerequisite Check:</strong> RBI Ombudsman eligibility is not automatic.
            Before escalating under RB-IOS, 2026, you must first file a written complaint with your
            bank/PSP (with proof retained) and wait <strong>30 days</strong> without resolution, or
            receive an unsatisfactory written reply.
          </div>
        )}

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
