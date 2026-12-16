import { useState } from "react";
import rulesData from "../data/rules.json" with { type: "json" };
import en from "../i18n/en.json" with { type: "json" };
import hi from "../i18n/hi.json" with { type: "json" };
import mr from "../i18n/mr.json" with { type: "json" };
import type { ClaimEvaluation, ClaimInput } from "../engine/ruleEngine.ts";
import type { LocaleCode } from "../engine/complaintLetter.ts";
import { IconArrowRight, IconEdit, IconSpeaker } from "./Icons";

const LOCALES: Record<LocaleCode, Record<string, string>> = { en, hi, mr };

interface VerificationResultsProps {
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  locale: LocaleCode;
  extractedFields: Record<string, boolean>;
  speechLang: string;
  onEditDetails: () => void;
  onSpeak: () => void;
  onBuildLetter: () => void;
}

function resolveRecipientLabel(
  role: ClaimEvaluation["eligibleRecipient"],
  copy: Record<string, string>
): string {
  switch (role) {
    case "ORIGINATOR_OR_ACCOUNT_HOLDER":
      return copy.vrRecipientOriginator;
    case "BENEFICIARY":
      return copy.vrRecipientBeneficiary;
    case "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW":
      return copy.vrRecipientManual;
    default:
      return copy.vrRecipientNone;
  }
}

export function VerificationResults({
  claim,
  evaluation,
  locale,
  extractedFields,
  speechLang,
  onEditDetails,
  onSpeak,
  onBuildLetter
}: VerificationResultsProps) {
  const [showRuleBasis, setShowRuleBasis] = useState(false);
  const copy = LOCALES[locale] ?? en;

  const isUncertainOrBlocked =
    evaluation.outcome !== "POTENTIALLY_COVERED_FAILED_TXN" ||
    evaluation.missingFields.length > 0;
  const isOverdue =
    evaluation.status === "OVERDUE_CLAIM_READY" || evaluation.lateDays > 0;

  const originalAmount = claim.amount ?? 0;
  const reversedDisplay =
    claim.reversed === "yes"
      ? `${copy.vrReversedPrefix} (${claim.reversalDate || copy.vrReversalDatePending})`
      : claim.reversed === "no"
        ? copy.vrNotReversed
        : copy.vrUnconfirmed;

  return (
    <section className="panel">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12
        }}
      >
        <div>
          <span
            className={`badge-tag ${
              isOverdue
                ? "badge-overdue"
                : isUncertainOrBlocked
                  ? ""
                  : "badge-confirmed"
            }`}
            style={
              !isOverdue && isUncertainOrBlocked
                ? {
                    background: "var(--warn-bg)",
                    border: "1px solid var(--warn-border)",
                    color: "var(--warn-ink)"
                  }
                : undefined
            }
          >
            {evaluation.outcome} · {evaluation.status}
          </span>
          <h2 className="section-heading" style={{ marginTop: 8 }}>
            {copy.vrPreliminaryAssessment}
          </h2>
        </div>

        <a
          href={evaluation.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn"
          style={{ padding: "7px 12px", fontSize: 12 }}
        >
          <span>{copy.vrOfficialSource}:</span>
          <span className="mono-code">{evaluation.circular}</span>
        </a>
      </div>

      {isUncertainOrBlocked && (
        <div className="notice-banner warn" style={{ marginTop: 14, marginBottom: 0 }}>
          <strong>{copy.vrReviewNoticePrefix}</strong> {evaluation.explanation.whyApplicableOrNot}
        </div>
      )}

      <div className="amount-row">
        <div className="amount-box">
          <div className="amount-label">{copy.vrOriginalAmountLabel}</div>
          <div className="amount-value">₹{originalAmount.toLocaleString("en-IN")}</div>
          <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
            <span className="badge-tag">
              {extractedFields.amount ? copy.aiExtracted : copy.userProvided}
            </span>{" "}
            <span>{copy.vrOriginalAmountSub}</span>
          </div>
        </div>

        <div className="amount-box">
          <div className="amount-label">{copy.vrReversalStatusLabel}</div>
          <div className="amount-value" style={{ fontSize: 17 }}>
            {reversedDisplay}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
            <span className="badge-tag">
              {claim.reversed === "unsure" ? copy.missingInfo : copy.userProvided}
            </span>{" "}
            <span>{copy.vrReversalSub}</span>
          </div>
        </div>

        <div
          className={`amount-box ${
            isOverdue && evaluation.compensationInr > 0
              ? "overdue-accent"
              : !isUncertainOrBlocked && evaluation.compensationInr > 0
                ? "highlight"
                : ""
          }`}
        >
          <div className="amount-label">{copy.vrPotentialCompLabel}</div>
          <div className="amount-value">₹{evaluation.compensationInr.toLocaleString("en-IN")}</div>
          <div
            className="tabular-num"
            style={{
              fontSize: 12,
              color:
                isOverdue && evaluation.compensationInr > 0
                  ? "#D6E5DD"
                  : !isUncertainOrBlocked && evaluation.compensationInr > 0
                    ? "#D6E5DD"
                    : "var(--ink-muted)",
              marginTop: 4,
              fontWeight: isOverdue && evaluation.compensationInr > 0 ? 600 : 400
            }}
          >
            {evaluation.lateDays} {copy.vrOverdueSuffix} · {copy.vrPotentialOnlyNote}
          </div>
        </div>
      </div>

      <div className="timeline-track" aria-label={copy.vrPreliminaryAssessment}>
        <div className="timeline-milestone">
          <div className="milestone-kicker" style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-subtle)" }}>
            {copy.vrTxnDateLabel}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
            {claim.date || copy.vrNotSet}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--ink-muted)", marginTop: 4 }}>
            {copy.vrChannelPrefix} {claim.type || copy.vrNotAvailable} ·{" "}
            <span className="badge-tag">
              {extractedFields.date ? copy.aiExtracted : copy.userProvided}
            </span>
          </div>
        </div>

        <div className="timeline-milestone">
          <div className="milestone-kicker" style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-subtle)" }}>
            {copy.vrDeadlineLabel}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
            {evaluation.deadline || copy.vrNotAvailable}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--ink-muted)", marginTop: 4 }}>
            {evaluation.tatDays !== null
              ? `T+${evaluation.tatDays} ${copy.vrCalendarDaySuffix}`
              : copy.vrNotApplicable}{" "}
            · <span className="badge-tag badge-confirmed">{copy.verifiedRule}</span>
          </div>
        </div>

        <div className={`timeline-milestone ${evaluation.lateDays > 0 ? "breached" : ""}`}>
          <div className="milestone-kicker" style={{ fontSize: 12, fontWeight: 700, color: evaluation.lateDays > 0 ? "var(--accent-emerald)" : "var(--ink-subtle)" }}>
            {copy.vrCalcEndDateLabel}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
            {evaluation.calculationEndDate || copy.vrNotAvailable}
          </div>
          <div className="milestone-overdue" style={{ fontSize: 12.5, color: evaluation.lateDays > 0 ? "var(--accent-emerald)" : "var(--ink-muted)", marginTop: 4 }}>
            {copy.vrDelayBeyondTatPrefix} {evaluation.lateDays} {copy.vrCalendarDaySuffix}
          </div>
        </div>
      </div>

      <div className="statutory-breakdown">
        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrWhatHappened}: </span>
          <span className="statutory-row-text">{evaluation.explanation.whatHappened}</span>
        </div>

        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrRuleChecked}: </span>
          <span className="statutory-row-text">
            {evaluation.explanation.ruleChecked}{" "}
            <span className="badge-tag badge-confirmed">{copy.verifiedRule}</span>
          </span>
        </div>

        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrWhyApplies}: </span>
          <span className="statutory-row-text">{evaluation.explanation.whyApplicableOrNot}</span>
        </div>

        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrRecipientTitle}: </span>
          <span className="statutory-row-text">
            {resolveRecipientLabel(evaluation.eligibleRecipient, copy)}
          </span>
        </div>

        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrEvidenceUsed}: </span>
          <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 6, marginLeft: 4 }}>
            <span className="badge-tag">
              {(extractedFields.type ? copy.aiExtracted : copy.userProvided)}: {copy.vrFieldChannel}
            </span>
            <span className="badge-tag">
              {(extractedFields.date ? copy.aiExtracted : copy.userProvided)}: {copy.vrFieldDate}
            </span>
            <span className="badge-tag">
              {(extractedFields.amount ? copy.aiExtracted : copy.userProvided)}: {copy.vrFieldAmount}
            </span>
            <span className="badge-tag">
              {copy.userProvided}: {copy.vrFieldReversal}
            </span>
          </span>
        </div>

        {evaluation.missingFields.length > 0 && (
          <div className="statutory-row">
            <span className="statutory-row-label" style={{ color: "var(--accent-emerald)" }}>
              {copy.missingInfo}:{" "}
            </span>
            <span className="badge-tag badge-overdue">{copy.missingInfo}</span>{" "}
            <span style={{ color: "var(--accent-emerald)", fontWeight: 600 }}>
              {evaluation.missingFields.join(", ")}
            </span>
          </div>
        )}

        <div className="statutory-row">
          <div className="statutory-row-label" style={{ marginBottom: 6 }}>
            {copy.vrAssumptionsTitle}{" "}
            <span className="badge-tag">{copy.unverifiedAssumption}</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: "var(--ink-muted)", display: "grid", gap: 4 }}>
            {evaluation.assumptions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="statutory-row">
          <span className="statutory-row-label">{copy.vrNextAction}: </span>
          <span style={{ color: "var(--ink-charcoal)" }}>
            {evaluation.explanation.recommendedNextAction}
          </span>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <button
          type="button"
          className="btn"
          style={{ padding: "6px 11px", fontSize: 12 }}
          onClick={() => setShowRuleBasis((prev) => !prev)}
        >
          {showRuleBasis ? copy.vrCollapseRule : copy.vrExpandRule}
        </button>
        {showRuleBasis && (
          <div className="mini-card" style={{ marginTop: 10, fontSize: 13, color: "var(--ink-muted)" }}>
            <div>
              <strong>{copy.vrDrawerCircularLabel}</strong> {rulesData.circular} (
              {copy.vrDrawerDatedPrefix} {rulesData.circularDate})
            </div>
            <div>
              <strong>{copy.vrDrawerDayBasisLabel}</strong> {copy.vrDrawerCalendarDays} ·{" "}
              <strong>{copy.vrDrawerRateLabel}</strong> ₹{rulesData.compensationPerDayInr}
              {copy.vrDrawerPerDaySuffix}
            </div>
            <div>
              <strong>{copy.vrDrawerOmbudsmanLabel}</strong> {rulesData.ombudsmanScheme}
            </div>
            <div style={{ marginTop: 6 }}>
              <a
                href={evaluation.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--accent-emerald)", fontWeight: 600 }}
              >
                {copy.vrDrawerOpenLink} ({evaluation.sourceUrl})
              </a>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={onEditDetails}>
          <IconEdit size={14} />
          {copy.vrEditDetails}
        </button>
        <button type="button" className="btn" onClick={onSpeak}>
          <IconSpeaker size={14} />
          {copy.vrReadAloudPrefix} ({speechLang})
        </button>
        <button type="button" className="btn btn-emerald" onClick={onBuildLetter}>
          {copy.vrGenerateLetter}
          <IconArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}
