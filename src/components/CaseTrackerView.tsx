import { useMemo, useState } from "react";
import type { ClaimEvaluation, ClaimInput } from "../engine/ruleEngine.ts";
import {
  buildNodalEscalationNotice,
  buildOmbudsmanEscalationSummary,
  type LocaleCode
} from "../engine/complaintLetter.ts";
import {
  advanceCaseStage,
  CASE_STAGES,
  evaluateCaseStatus,
  generateCaseCalendarIcs,
  getEscalationChecklists,
  recordBankReply,
  recordBankSubmission,
  type CaseStage,
  type DisputeCase
} from "../engine/caseTracker.ts";
import "./CaseTrackerView.css";

interface CaseTrackerViewProps {
  cases: DisputeCase[];
  selectedCaseId: string | null;
  currentClaim: ClaimInput;
  currentEvaluation: ClaimEvaluation;
  locale: LocaleCode;
  t: Record<string, string>;
  onSelectCase: (caseId: string) => void;
  onTrackCurrentClaim: () => void;
  onUpdateCase: (updated: DisputeCase) => void;
  onDeleteCase: (caseId: string) => void;
}

const STAGE_SHORT_LABELS: Record<CaseStage, string> = {
  DRAFT: "1. Draft",
  SUBMITTED_TO_BANK: "2. Bank Filed",
  BANK_REPLIED: "3. Bank Reply",
  ESCALATED_NODAL: "4. Nodal (PNO)",
  OMBUDSMAN_READY: "5. Omb. Ready",
  OMBUDSMAN_FILED: "6. Omb. Filed",
  RESOLVED: "7. Resolved"
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CaseTrackerView({
  cases,
  selectedCaseId,
  locale,
  t,
  onSelectCase,
  onTrackCurrentClaim,
  onUpdateCase,
  onDeleteCase
}: CaseTrackerViewProps) {
  const activeCase = useMemo(() => {
    if (cases.length === 0) return null;
    return cases.find((c) => c.caseId === selectedCaseId) ?? cases[0];
  }, [cases, selectedCaseId]);

  const [complaintDate, setComplaintDate] = useState<string>(todayIso());
  const [complaintRef, setComplaintRef] = useState<string>("");
  const [complaintNotes, setComplaintNotes] = useState<string>("");

  const [replyDate, setReplyDate] = useState<string>(todayIso());
  const [replySummary, setReplySummary] = useState<string>("");
  const [replyUnsatisfactory, setReplyUnsatisfactory] = useState<boolean>(true);

  const [manualStage, setManualStage] = useState<CaseStage>("ESCALATED_NODAL");
  const [stageNote, setStageNote] = useState<string>("");

  const [letterType, setLetterType] = useState<"NODAL" | "OMBUDSMAN">("NODAL");
  const [copied, setCopied] = useState<boolean>(false);

  const live = useMemo(() => {
    if (!activeCase) return null;
    return evaluateCaseStatus(activeCase);
  }, [activeCase]);

  const checklists = useMemo(() => {
    if (!activeCase || !live) return [];
    return getEscalationChecklists(activeCase, live);
  }, [activeCase, live]);

  const activeLetter = useMemo(() => {
    if (!activeCase || !live) return null;
    const payload = {
      locale,
      claim: activeCase.claim,
      evaluation: activeCase.evaluation,
      bankComplaintDate: activeCase.bankComplaintDate,
      bankComplaintRef: activeCase.bankComplaintRef,
      daysElapsedSinceComplaint: live.daysSinceBankComplaint,
      bankReplyDate: activeCase.bankReplyDate,
      bankReplySummary: activeCase.bankReplySummary,
      bankReplyUnsatisfactory: activeCase.bankReplyUnsatisfactory,
      liveLateDays: live.liveLateDays,
      liveAccruedCompensationInr: live.liveAccruedCompensationInr,
      asOfDate: live.asOfDate
    };
    return letterType === "NODAL"
      ? buildNodalEscalationNotice(payload)
      : buildOmbudsmanEscalationSummary(payload);
  }, [activeCase, live, locale, letterType]);

  function handleSubmitBankComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCase || !complaintDate) return;
    const updated = recordBankSubmission(
      activeCase,
      complaintDate,
      complaintRef,
      complaintNotes
    );
    onUpdateCase(updated);
    setComplaintRef("");
    setComplaintNotes("");
  }

  function handleRecordBankReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCase || !replyDate) return;
    const updated = recordBankReply(
      activeCase,
      replyDate,
      replySummary,
      replyUnsatisfactory
    );
    onUpdateCase(updated);
    setReplySummary("");
  }

  function handleAdvanceStage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCase) return;
    const updated = advanceCaseStage(activeCase, manualStage, todayIso(), stageNote);
    onUpdateCase(updated);
    setStageNote("");
  }

  function handleDownloadIcs() {
    if (!activeCase) return;
    const icsContent = generateCaseCalendarIcs(activeCase);
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeId = activeCase.caseId.replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `reclaimr_${safeId}_deadlines.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleCopyLetter() {
    if (!activeLetter) return;
    try {
      await navigator.clipboard.writeText(
        `Subject: ${activeLetter.subject}\n\n${activeLetter.body}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <section className="panel ct-root">
      <div className="ct-header no-print">
        <div>
          <span className="eyebrow">RB-IOS Statutory Timeline & Escalation</span>
          <h2 className="ct-title">{t.ctTitle}</h2>
          <p className="ct-subtitle">{t.ctSubtitle}</p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onTrackCurrentClaim}>
          + {t.ctTrackCurrentBtn}
        </button>
      </div>

      {cases.length === 0 ? (
        <div className="notice-banner no-print">{t.ctEmptyState}</div>
      ) : (
        <>
          <div className="ct-case-selector no-print" role="list" aria-label="Tracked dispute cases">
            {cases.map((c) => {
              const summary = evaluateCaseStatus(c);
              const isSelected = activeCase?.caseId === c.caseId;
              return (
                <button
                  key={c.caseId}
                  type="button"
                  className={`ct-case-pill ${isSelected ? "active" : ""}`}
                  onClick={() => onSelectCase(c.caseId)}
                >
                  <span className="ct-case-pill-title">{c.title}</span>
                  <span className="ct-case-pill-meta">
                    <span>{c.stage}</span>
                    <span>₹{summary.liveAccruedCompensationInr.toLocaleString("en-IN")}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {activeCase && live && (
            <div className="ct-root">
              <div className="ct-actions-bar no-print" style={{ justifyContent: "space-between" }}>
                <div>
                  <span className="badge-tag badge-confirmed">{activeCase.stage}</span>{" "}
                  <strong style={{ fontSize: 15, marginLeft: 6 }}>{activeCase.title}</strong>
                  {activeCase.bankComplaintRef && (
                    <span className="badge-tag" style={{ marginLeft: 8 }}>
                      Docket: {activeCase.bankComplaintRef}
                    </span>
                  )}
                </div>

                <div className="ct-actions-bar">
                  <button type="button" className="btn btn-emerald" onClick={handleDownloadIcs}>
                    {t.ctExportCalendar}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onDeleteCase(activeCase.caseId)}
                  >
                    {t.ctDeleteCase}
                  </button>
                </div>
              </div>

              {/* 7-stage visual progress stepper */}
              <div className="ct-stage-track no-print" aria-label="Case lifecycle progress">
                {CASE_STAGES.map((stg, idx) => {
                  const activeIdx = CASE_STAGES.indexOf(activeCase.stage);
                  const cls =
                    idx === activeIdx ? "current" : idx < activeIdx ? "done" : "";
                  return (
                    <div key={stg} className={`ct-stage-node ${cls}`}>
                      <span>{STAGE_SHORT_LABELS[stg]}</span>
                    </div>
                  );
                })}
              </div>

              {/* Live Alerts */}
              {live.alerts.length > 0 && (
                <div className="ct-alerts no-print">
                  {live.alerts.map((alert) => (
                    <div key={alert.code} className={`ct-alert ct-alert--${alert.severity}`}>
                      <div>
                        <div className="ct-alert-title">{alert.title}</div>
                        <div className="ct-alert-detail">{alert.detail}</div>
                      </div>
                      <span className="badge-tag">{alert.code}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Key Statutory Deadlines & Live Compensation */}
              <div className="ct-metrics-grid no-print">
                <div className="ct-metric">
                  <div className="ct-metric-label">RBI TAT Deadline</div>
                  <div className="ct-metric-value">{activeCase.tatDeadline || "N/A"}</div>
                </div>
                <div className="ct-metric">
                  <div className="ct-metric-label">30-Day Bank Due</div>
                  <div className="ct-metric-value">{activeCase.bankResponseDueDate || "Not filed"}</div>
                </div>
                <div className="ct-metric">
                  <div className="ct-metric-label">Ombudsman 1-Yr Limit</div>
                  <div className="ct-metric-value">{activeCase.ombudsmanFilingDeadline || "Pending"}</div>
                </div>
                <div className="ct-metric ct-metric--highlight">
                  <div className="ct-metric-label">
                    Live Accrued ({live.liveLateDays}d × ₹100)
                  </div>
                  <div className="ct-metric-value">
                    ₹{live.liveAccruedCompensationInr.toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              {/* Action Forms */}
              <div className="ct-two-col no-print">
                <form className="ct-card" onSubmit={handleSubmitBankComplaint}>
                  <h3 className="ct-card-title">{t.ctLogComplaintHeading}</h3>
                  <label className="field-label">
                    Written Complaint Date
                    <input
                      className="field-input"
                      type="date"
                      value={complaintDate}
                      onChange={(e) => setComplaintDate(e.target.value)}
                      required
                    />
                  </label>
                  <label className="field-label">
                    Bank Complaint / Docket Ref
                    <input
                      className="field-input"
                      type="text"
                      value={complaintRef}
                      onChange={(e) => setComplaintRef(e.target.value)}
                      placeholder="e.g., SR8472910 / CRN551029"
                    />
                  </label>
                  <label className="field-label">
                    Notes (Optional)
                    <input
                      className="field-input"
                      type="text"
                      value={complaintNotes}
                      onChange={(e) => setComplaintNotes(e.target.value)}
                      placeholder="Sent via email to Grievance Cell"
                    />
                  </label>
                  <button type="submit" className="btn btn-primary">
                    Log Bank Submission
                  </button>
                </form>

                <form className="ct-card" onSubmit={handleRecordBankReply}>
                  <h3 className="ct-card-title">{t.ctLogReplyHeading}</h3>
                  <label className="field-label">
                    Bank Reply Date
                    <input
                      className="field-input"
                      type="date"
                      value={replyDate}
                      onChange={(e) => setReplyDate(e.target.value)}
                      required
                    />
                  </label>
                  <label className="field-label">
                    Bank Response Summary
                    <textarea
                      className="ct-textarea"
                      value={replySummary}
                      onChange={(e) => setReplySummary(e.target.value)}
                      placeholder="e.g., Bank closed ticket claiming beneficiary credited without UTR..."
                    />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={replyUnsatisfactory}
                      onChange={(e) => setReplyUnsatisfactory(e.target.checked)}
                    />
                    Unsatisfactory / rejected (unlocks RBI Ombudsman immediately)
                  </label>
                  <button type="submit" className="btn btn-primary">
                    Record Bank Reply
                  </button>
                </form>
              </div>

              {/* Manual Stage Advance + Guided Checklists */}
              <div className="ct-two-col no-print">
                <form className="ct-card" onSubmit={handleAdvanceStage}>
                  <h3 className="ct-card-title">{t.ctAdvanceStageHeading}</h3>
                  <label className="field-label">
                    Update Lifecycle Stage
                    <select
                      className="field-select"
                      value={manualStage}
                      onChange={(e) => setManualStage(e.target.value as CaseStage)}
                    >
                      {CASE_STAGES.map((stg) => (
                        <option key={stg} value={stg}>
                          {STAGE_SHORT_LABELS[stg]} ({stg})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Audit Note
                    <input
                      className="field-input"
                      type="text"
                      value={stageNote}
                      onChange={(e) => setStageNote(e.target.value)}
                      placeholder="e.g., Filed on cms.rbi.org.in, acknowledgement #..."
                    />
                  </label>
                  <button type="submit" className="btn">
                    Update Stage
                  </button>
                </form>

                <div className="ct-card">
                  <h3 className="ct-card-title">{t.ctTimelineHeading}</h3>
                  <ul className="ct-timeline">
                    {activeCase.timelineEvents.map((evt) => (
                      <li key={evt.id} className="ct-timeline-item">
                        <div className="ct-timeline-head">
                          <strong>{evt.label}</strong>
                          <span className="ct-timeline-date">{evt.date}</span>
                        </div>
                        {evt.details && <div className="ct-timeline-detail">{evt.details}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Guided Escalation Checklists */}
              <div className="ct-two-col no-print">
                {checklists.map((group) => (
                  <div key={group.stageKey} className="ct-card">
                    <div>
                      <h3 className="ct-card-title">{group.title}</h3>
                      <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--ink-muted)" }}>
                        {group.subtitle}
                      </p>
                    </div>
                    <ul className="ct-checklist">
                      {group.items.map((item) => (
                        <li key={item.id} className="ct-checklist-item">
                          <span className={`ct-check-mark ${item.completed ? "done" : ""}`}>
                            {item.completed ? "✓" : "•"}
                          </span>
                          <div>
                            <strong>{item.label}</strong>
                            <div style={{ color: "var(--ink-muted)", fontSize: 11.5, marginTop: 2 }}>
                              {item.detail}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Automated Escalation Letters */}
              {activeLetter && (
                <div className="ct-root">
                  <div className="ct-actions-bar no-print" style={{ justifyContent: "space-between" }}>
                    <h3 className="ct-card-title" style={{ fontSize: 16 }}>
                      {t.ctLettersHeading}
                    </h3>
                    <div className="ct-actions-bar">
                      <button
                        type="button"
                        className={`btn ${letterType === "NODAL" ? "btn-primary" : ""}`}
                        onClick={() => setLetterType("NODAL")}
                      >
                        {t.ctNodalLetterBtn}
                      </button>
                      <button
                        type="button"
                        className={`btn ${letterType === "OMBUDSMAN" ? "btn-primary" : ""}`}
                        onClick={() => setLetterType("OMBUDSMAN")}
                      >
                        {t.ctOmbudsmanLetterBtn}
                      </button>
                    </div>
                  </div>

                  <div className="letter-sheet">
                    <div className="letter-subject-line">
                      <strong>Subject:</strong> {activeLetter.subject}
                    </div>
                    <pre className="letter-body-pre">{activeLetter.body}</pre>
                  </div>

                  <div className="ct-actions-bar no-print">
                    <button type="button" className="btn btn-primary" onClick={handleCopyLetter}>
                      {copied ? t.ctCopied : t.ctCopyLetter}
                    </button>
                    <button type="button" className="btn" onClick={() => window.print()}>
                      {t.ctPrintLetter}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default CaseTrackerView;
