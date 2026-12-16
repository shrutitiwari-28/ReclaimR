import { useMemo, useState } from "react";
import type { ClaimEvaluation, ClaimInput } from "../engine/ruleEngine.ts";
import {
  anonymizeClaimForInsights,
  detectCaseInconsistencies,
  getSimilarCaseInsights,
  listAnonymisedContributions,
  saveAnonymisedContribution,
  type AnonymisedCaseRecord,
  type ResolutionStageOutcome
} from "../engine/realWorldIntelligence.ts";
import "./ResolutionInsightsPanel.css";

interface ResolutionInsightsPanelProps {
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  t: Record<string, string>;
}

export function ResolutionInsightsPanel({
  claim,
  evaluation,
  t
}: ResolutionInsightsPanelProps) {
  const [localRecords, setLocalRecords] = useState<AnonymisedCaseRecord[]>(() =>
    listAnonymisedContributions()
  );
  const [optIn, setOptIn] = useState<boolean>(false);
  const [resolvedStage, setResolvedStage] =
    useState<ResolutionStageOutcome>("UNRESOLVED");
  const [resolutionDaysInput, setResolutionDaysInput] = useState<string>("");
  const [compReceived, setCompReceived] = useState<boolean>(false);
  const [contribNotice, setContribNotice] = useState<string>("");

  const inconsistencies = useMemo(
    () => detectCaseInconsistencies(claim, evaluation),
    [claim, evaluation]
  );

  const insights = useMemo(
    () => getSimilarCaseInsights(claim, evaluation, localRecords),
    [claim, evaluation, localRecords]
  );

  const scrubbedPreview = useMemo(() => {
    const parsedDays =
      resolutionDaysInput.trim() !== "" && Number.isFinite(Number(resolutionDaysInput))
        ? Number(resolutionDaysInput)
        : null;
    return anonymizeClaimForInsights(claim, evaluation, {
      resolvedStage,
      resolutionDays: parsedDays,
      compensationReceived: compReceived
    });
  }, [claim, evaluation, resolvedStage, resolutionDaysInput, compReceived]);

  function handleContribute() {
    if (!optIn) return;
    const updated = saveAnonymisedContribution(scrubbedPreview);
    setLocalRecords(updated);
    setContribNotice(t.riContributedSuccess);
  }

  function handleExportJson() {
    const exportPayload = {
      exportedAtMonth: new Date().toISOString().slice(0, 7),
      totalRecords: localRecords.length > 0 ? localRecords.length : 1,
      records: localRecords.length > 0 ? localRecords : [scrubbedPreview]
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: "application/json;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reclaimr_anonymised_outcomes.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel ri-panel no-print" aria-label={t.riTitle}>
      <div className="ri-header">
        <div>
          <span className="eyebrow">{t.riEyebrow}</span>
          <h3 className="ri-title">{t.riTitle}</h3>
          <p className="ri-sub">{insights.disclaimer}</p>
        </div>
        <span className="badge-tag">
          {insights.datasetLabel} · n={insights.baselineCaseCount}
          {insights.localMatchingCases > 0 ? ` (+${insights.localMatchingCases} local)` : ""}
        </span>
      </div>

      {/* 1. Deterministic Record Consistency Check */}
      <div className="ri-section-box">
        <h4 className="ri-box-title">
          <span>{t.riConsistencyHeading}</span>
          <span
            className={`badge-tag ${inconsistencies.length === 0 ? "badge-confirmed" : ""}`}
          >
            {inconsistencies.length === 0
              ? "PASS"
              : `${inconsistencies.length} FLAG(S)`}
          </span>
        </h4>

        {inconsistencies.length === 0 ? (
          <div className="ri-pass-banner">✓ {t.riConsistencyPass}</div>
        ) : (
          <div className="ri-issue-list">
            {inconsistencies.map((issue) => (
              <div
                key={issue.code}
                className={`ri-issue ${issue.severity === "error" ? "ri-issue--error" : ""}`}
              >
                <strong>{issue.title}:</strong> {issue.detail}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Similar Verified Cases & Timeline Comparison */}
      <div className="ri-section-box">
        <h4 className="ri-box-title">
          <span>
            {t.riBenchmarksHeading} ({insights.channelLabel} · {insights.bankCategoryLabel})
          </span>
        </h4>

        <div className="ri-kpi-grid">
          <div className="ri-kpi">
            <div className="ri-kpi-label">Typical Auto-Reversal</div>
            <div className="ri-kpi-value">{insights.autoReversalDays.median}d median</div>
            <div className="ri-kpi-note">P90: {insights.autoReversalDays.p90} calendar days</div>
          </div>

          <div className="ri-kpi">
            <div className="ri-kpi-label">Post-Complaint Resolution</div>
            <div className="ri-kpi-value">
              {insights.postComplaintResolutionDays.median}d median
            </div>
            <div className="ri-kpi-note">
              P90: {insights.postComplaintResolutionDays.p90} calendar days
              {insights.localObservedMedianDays !== null
                ? ` · Local median: ${insights.localObservedMedianDays}d`
                : ""}
            </div>
          </div>

          <div className="ri-kpi">
            <div className="ri-kpi-label">{insights.bankCategoryLabel}</div>
            <div className="ri-kpi-value">
              {insights.bankCategoryResolutionDays
                ? `${insights.bankCategoryResolutionDays.median}d median`
                : "General"}
            </div>
            <div className="ri-kpi-note">
              {insights.bankCategoryResolutionDays
                ? `P90: ${insights.bankCategoryResolutionDays.p90} calendar days`
                : "Enter bank name for category benchmarks"}
            </div>
          </div>
        </div>

        {insights.nodalEscalationLiftNote && (
          <p className="ri-sub" style={{ color: "var(--ink-charcoal)" }}>
            <strong>Category Insight:</strong> {insights.nodalEscalationLiftNote}
          </p>
        )}
      </div>

      {/* 3. Escalation Success Rates + Upfront High-Leverage Proof */}
      <div className="ri-two-col">
        <div className="ri-section-box">
          <h4 className="ri-box-title">{t.riEscalationHeading}</h4>
          <div className="ri-bar-stack">
            <div className="ri-bar-row">
              <div className="ri-bar-head">
                <span>Branch / Customer Care</span>
                <span>{insights.escalationSuccessRatesPct.customerCare}%</span>
              </div>
              <div className="ri-bar-track">
                <div
                  className="ri-bar-fill"
                  style={{ width: `${insights.escalationSuccessRatesPct.customerCare}%` }}
                />
              </div>
            </div>

            <div className="ri-bar-row">
              <div className="ri-bar-head">
                <span>Principal Nodal Officer (PNO)</span>
                <span>{insights.escalationSuccessRatesPct.principalNodalOfficer}%</span>
              </div>
              <div className="ri-bar-track">
                <div
                  className="ri-bar-fill"
                  style={{ width: `${insights.escalationSuccessRatesPct.principalNodalOfficer}%` }}
                />
              </div>
            </div>

            <div className="ri-bar-row">
              <div className="ri-bar-head">
                <span>RBI Integrated Ombudsman</span>
                <span>{insights.escalationSuccessRatesPct.rbiOmbudsman}%</span>
              </div>
              <div className="ri-bar-track">
                <div
                  className="ri-bar-fill"
                  style={{ width: `${insights.escalationSuccessRatesPct.rbiOmbudsman}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="ri-section-box">
          <h4 className="ri-box-title">{t.riProofHeading}</h4>
          <ul className="ri-proof-list">
            {insights.upfrontHighLeverageProof.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* 4. Common Bank Rejection Excuses & Counter-Evidence */}
      <div className="ri-section-box">
        <h4 className="ri-box-title">{t.riExcusesHeading}</h4>
        <ul className="ri-excuse-list">
          {insights.commonBankExcuses.map((entry) => (
            <li key={entry.excuse} className="ri-excuse-item">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong>“{entry.excuse}”</strong>
                <span className="badge-tag">~{entry.frequencyPct}% of pushbacks</span>
              </div>
              <div style={{ marginTop: 4, color: "var(--ink-muted)" }}>
                <strong>Counter-evidence:</strong> {entry.counterEvidence}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* 5. Opt-In Anonymised Outcome Sharing */}
      <div className="ri-section-box">
        <h4 className="ri-box-title">
          <span>{t.riContributeHeading}</span>
          <span className="badge-tag badge-confirmed">
            Zero PII · {localRecords.length} saved locally
          </span>
        </h4>

        <div className="ri-contrib-controls">
          <label className="field-label">
            Resolution Stage Reached (Optional)
            <select
              className="field-select"
              value={resolvedStage}
              onChange={(e) => setResolvedStage(e.target.value as ResolutionStageOutcome)}
            >
              <option value="UNRESOLVED">Still Unresolved</option>
              <option value="AUTO_REVERSED">Auto-Reversed</option>
              <option value="CUSTOMER_CARE">Resolved at Customer Care</option>
              <option value="PRINCIPAL_NODAL_OFFICER">Resolved at Principal Nodal Officer</option>
              <option value="RBI_OMBUDSMAN">Resolved at RBI Ombudsman</option>
            </select>
          </label>

          <label className="field-label">
            Total Days to Resolution (Optional)
            <input
              className="field-input"
              type="number"
              min={0}
              value={resolutionDaysInput}
              onChange={(e) => setResolutionDaysInput(e.target.value)}
              placeholder="e.g., 7"
            />
          </label>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={compReceived}
            onChange={(e) => setCompReceived(e.target.checked)}
          />
          Statutory ₹100/day delay compensation was credited
        </label>

        <div>
          <div style={{ fontSize: 11, fontFamily: "var(--mono)", color: "var(--ink-muted)", marginBottom: 6 }}>
            Exact scrubbed payload (no names, UPI IDs, UTRs, bank names, or exact dates):
          </div>
          <pre className="ri-json-preview">{JSON.stringify(scrubbedPreview, null, 2)}</pre>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 500 }}>
          <input
            type="checkbox"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
          />
          {t.riContributeOptIn}
        </label>

        <div className="ri-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleContribute}
            disabled={!optIn}
          >
            {t.riContributeBtn}
          </button>
          <button type="button" className="btn" onClick={handleExportJson}>
            {t.riExportJsonBtn}
          </button>
        </div>

        {contribNotice && (
          <div role="status" className="ri-pass-banner">
            {contribNotice}
          </div>
        )}
      </div>
    </section>
  );
}

export default ResolutionInsightsPanel;
