import { useState } from "react";
import "../styles/receipt.css";
import rulesData from "../data/rules.json" with { type: "json" };
import en from "../i18n/en.json" with { type: "json" };
import hi from "../i18n/hi.json" with { type: "json" };
import mr from "../i18n/mr.json" with { type: "json" };
import type { ClaimEvaluation, ClaimInput } from "../engine/ruleEngine.ts";
import type { LocaleCode } from "../engine/complaintLetter.ts";
import { FAILED_TRANSACTION_RULES } from "../regulatory/datasets/failedTransactionRules.ts";
import type { FieldProvenance } from "./EvidenceAndHistory.tsx";
import { IconArrowRight, IconDocument, IconEdit, IconSpeaker } from "./Icons";

const LOCALES: Record<LocaleCode, Record<string, string>> = { en, hi, mr };

interface VerificationResultsProps {
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  locale: LocaleCode;
  fieldProvenance: Record<string, FieldProvenance>;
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

function resolveProvenanceText(
  state: FieldProvenance | undefined,
  copy: Record<string, string>
): string {
  if (state === "extracted") return copy.aiExtracted;
  if (state === "confirmed") return copy.userConfirmed;
  return copy.manuallyEntered;
}

export function VerificationResults({
  claim,
  evaluation,
  locale,
  fieldProvenance,
  speechLang,
  onEditDetails,
  onSpeak,
  onBuildLetter
}: VerificationResultsProps) {
  const [showRuleBasis, setShowRuleBasis] = useState(false);
  const copy = LOCALES[locale] ?? en;

  const matchedRule = evaluation.ruleId
    ? FAILED_TRANSACTION_RULES.find((r) => r.ruleId === evaluation.ruleId)
    : undefined;

  const requiresManualReview =
    evaluation.outcome === "MANUAL_REVIEW_REQUIRED" ||
    evaluation.status === "MANUAL_REVIEW_REQUIRED" ||
    Boolean(matchedRule?.manualReviewReasonIfAny);

  const ruleBadge = (() => {
    if (requiresManualReview) {
      return { label: copy.requiresManualReview, verified: false };
    }
    if (
      evaluation.outcome === "INSUFFICIENT_EVIDENCE" ||
      evaluation.status === "INSUFFICIENT_EVIDENCE"
    ) {
      return { label: copy.missingInfo, verified: false };
    }
    if (
      evaluation.outcome === "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT" ||
      evaluation.outcome === "OUTSIDE_VERIFIED_RULE_SCOPE"
    ) {
      return { label: copy.vrOutsideScope, verified: false };
    }
    if (matchedRule?.verificationStatus === "VERIFIED") {
      return {
        label: `${copy.verifiedRule} (${matchedRule.verificationStatus})`,
        verified: true
      };
    }
    return {
      label: matchedRule?.verificationStatus ?? copy.requiresManualReview,
      verified: false
    };
  })();

  const isSupportedTatOutcome =
    evaluation.outcome === "POTENTIALLY_COVERED_FAILED_TXN" &&
    !requiresManualReview &&
    evaluation.missingFields.length === 0;

  const isUncertaintyStatus =
    !isSupportedTatOutcome ||
    evaluation.status === "INSUFFICIENT_EVIDENCE" ||
    evaluation.status === "CLOCK_ACTIVE" ||
    evaluation.status === "OUT_OF_SCOPE_FRAUD" ||
    evaluation.status === "NOT_ELIGIBLE" ||
    evaluation.status === "MANUAL_REVIEW_REQUIRED";

  const showConditionalEstimateCard =
    isSupportedTatOutcome &&
    evaluation.lateDays > 0 &&
    evaluation.compensationInr > 0;

  const channelLabel =
    claim.type && claim.type in rulesData.channels
      ? rulesData.channels[claim.type as keyof typeof rulesData.channels].label
      : claim.type || copy.vrNotAvailable;

  const amountDisplay =
    typeof claim.amount === "number"
      ? `₹${claim.amount.toLocaleString("en-IN")}`
      : copy.vrNotAvailable;

  const reversedDisplay =
    claim.reversed === "yes"
      ? `${copy.vrReversedPrefix} (${claim.reversalDate || copy.vrReversalDatePending})`
      : claim.reversed === "no"
        ? copy.vrNotReversed
        : copy.vrUnconfirmed;

  const recipientLabel = resolveRecipientLabel(evaluation.eligibleRecipient, copy);

  function renderProvenanceTag(field: string) {
    const state = fieldProvenance[field] ?? "manual";
    return (
      <span className={`badge-tag ${state === "confirmed" ? "badge-confirmed" : ""}`}>
        {resolveProvenanceText(state, copy)}
      </span>
    );
  }

  function renderRuleStatusBadge() {
    return (
      <span
        className={`badge-tag ${ruleBadge.verified ? "badge-confirmed" : ""}`}
        style={
          !ruleBadge.verified
            ? {
                background: "var(--warn-bg)",
                border: "1px solid var(--warn-border)",
                color: "var(--warn-ink)"
              }
            : undefined
        }
      >
        {ruleBadge.label}
      </span>
    );
  }

  function handleJumpToEvidence() {
    document
      .querySelector(".secondary-sections")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="receipt-shell">
      <article className="receipt-doc" aria-label="Rule-Check Receipt">
        <header className="receipt-header">
          <div className="receipt-brand-block">
            <span className="receipt-wordmark">RECLAIMR</span>
            <h2 className="receipt-title">Rule-Check Receipt</h2>
            <p className="receipt-subline">
              Generated by ReclaimR · Not an official RBI decision
            </p>
          </div>

          <div className="receipt-header-meta">
            <span
              className={`badge-tag ${
                showConditionalEstimateCard
                  ? "badge-overdue"
                  : isUncertaintyStatus
                    ? ""
                    : "badge-confirmed"
              }`}
              style={
                !showConditionalEstimateCard && isUncertaintyStatus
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

            <a
              href={evaluation.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="receipt-source-link"
            >
              <span>{copy.vrOfficialSource}:</span>
              <span className="mono-code">{evaluation.circular}</span>
            </a>
          </div>
        </header>

        <section className="receipt-section" aria-labelledby="receipt-sec-01">
          <h3 id="receipt-sec-01" className="receipt-section-heading">
            <span className="receipt-section-num">01</span>
            <span>· Transaction facts</span>
          </h3>

          <dl className="receipt-kv">
            <div className="receipt-kv-row">
              <dt>Payment type</dt>
              <dd>
                <span className="receipt-kv-value">{channelLabel}</span>
                {renderProvenanceTag("type")}
              </dd>
            </div>

            <div className="receipt-kv-row">
              <dt>Transaction amount</dt>
              <dd>
                <span className="receipt-kv-value">{amountDisplay}</span>
                {renderProvenanceTag("amount")}
              </dd>
            </div>

            <div className="receipt-kv-row">
              <dt>Reversal status</dt>
              <dd>
                <span className="receipt-kv-value">{reversedDisplay}</span>
                {claim.reversed === "unsure" ? (
                  <span className="badge-tag">{copy.missingInfo}</span>
                ) : (
                  renderProvenanceTag("reversed")
                )}
              </dd>
            </div>

            <div className="receipt-kv-row">
              <dt>Transaction date (T)</dt>
              <dd>
                <span className="receipt-kv-value">{claim.date || copy.vrNotSet}</span>
                {renderProvenanceTag("date")}
              </dd>
            </div>

            <div className="receipt-kv-row">
              <dt>Applicable deadline</dt>
              <dd>
                <span className="receipt-kv-value">
                  {evaluation.deadline || copy.vrNotAvailable}
                  {evaluation.tatDays !== null
                    ? ` (T+${evaluation.tatDays} ${copy.vrCalendarDaySuffix})`
                    : ""}
                </span>
                {renderRuleStatusBadge()}
              </dd>
            </div>

            <div className="receipt-kv-row">
              <dt>Evaluation date</dt>
              <dd>
                <span className="receipt-kv-value">
                  {evaluation.calculationEndDate || claim.asOfDate || copy.vrNotAvailable}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        <section className="receipt-section" aria-labelledby="receipt-sec-02">
          <h3 id="receipt-sec-02" className="receipt-section-heading">
            <span className="receipt-section-num">02</span>
            <span>· Applicable rule</span>
          </h3>

          <div className="receipt-rule-list">
            <p className="receipt-rule-item">
              <strong>{copy.vrRuleChecked}: </strong>
              {evaluation.explanation.ruleChecked} {renderRuleStatusBadge()}
            </p>
            <p className="receipt-rule-item">
              <strong>{copy.vrWhatHappened}: </strong>
              {evaluation.explanation.whatHappened}
            </p>
            <p className="receipt-rule-item">
              <strong>{copy.vrWhyApplies}: </strong>
              {evaluation.explanation.whyApplicableOrNot}
            </p>
            <p className="receipt-rule-item">
              <strong>{copy.vrRecipientTitle}: </strong>
              {recipientLabel}
            </p>
          </div>

          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn"
              style={{ padding: "8px 14px", fontSize: "0.8rem" }}
              aria-expanded={showRuleBasis}
              onClick={() => setShowRuleBasis((prev) => !prev)}
            >
              {showRuleBasis ? copy.vrCollapseRule : copy.vrExpandRule}
            </button>

            {showRuleBasis && (
              <div className="receipt-rule-drawer">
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
                <div>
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
        </section>

        <section className="receipt-section" aria-labelledby="receipt-sec-03">
          <h3 id="receipt-sec-03" className="receipt-section-heading">
            <span className="receipt-section-num">03</span>
            <span>· Deadline calculation</span>
          </h3>

          <div className="receipt-tracks">
            <div className="receipt-track receipt-track-primary">
              <div className="receipt-track-head">
                <div>
                  <span className="receipt-track-label">Track A · Auto-Reversal Clock</span>
                  <h4 className="receipt-track-title">
                    Statutory Auto-Reversal TAT Window (
                    {evaluation.tatDays !== null
                      ? `T to T+${evaluation.tatDays} calendar days`
                      : copy.vrNotApplicable}
                    )
                  </h4>
                </div>
                {renderRuleStatusBadge()}
              </div>

              <div className="receipt-milestones">
                <div className="receipt-milestone">
                  <div className="receipt-milestone-label">{copy.vrTxnDateLabel}</div>
                  <div className="receipt-milestone-value">
                    {claim.date || copy.vrNotSet}
                  </div>
                  <div className="receipt-milestone-note">
                    {copy.vrChannelPrefix} {claim.type || copy.vrNotAvailable}
                  </div>
                </div>

                <div className="receipt-milestone">
                  <div className="receipt-milestone-label">{copy.vrDeadlineLabel}</div>
                  <div className="receipt-milestone-value">
                    {evaluation.deadline || copy.vrNotAvailable}
                  </div>
                  <div className="receipt-milestone-note">
                    {evaluation.tatDays !== null
                      ? `T+${evaluation.tatDays} ${copy.vrCalendarDaySuffix}`
                      : copy.vrNotApplicable}
                  </div>
                </div>

                <div
                  className={`receipt-milestone ${
                    showConditionalEstimateCard ? "breached" : ""
                  }`}
                >
                  <div className="receipt-milestone-label">{copy.vrCalcEndDateLabel}</div>
                  <div className="receipt-milestone-value">
                    {evaluation.calculationEndDate || copy.vrNotAvailable}
                  </div>
                  <div className="receipt-milestone-note">
                    {copy.vrDelayBeyondTatPrefix} {evaluation.lateDays}{" "}
                    {copy.vrCalendarDaySuffix}
                  </div>
                </div>
              </div>
            </div>

            <div className="receipt-track receipt-track-secondary">
              <div className="receipt-track-head">
                <div>
                  <span className="receipt-track-label">Track B · Separate Escalation Clock</span>
                  <h4 className="receipt-track-title">
                    Bank Grievance &amp; RBI Ombudsman Escalation Timeline
                  </h4>
                </div>
                <span className="badge-tag mono-code">{rulesData.ombudsmanScheme}</span>
              </div>

              <div className="receipt-ombudsman-grid">
                <div className="receipt-ombudsman-cell">
                  <strong>{rulesData.bankResponseDays}-day bank response window</strong>
                  Starts only after you submit a formal written complaint to your bank or
                  payment service provider — independent of the auto-reversal TAT above.
                </div>
                <div className="receipt-ombudsman-cell">
                  <strong>RB-IOS escalation prerequisites</strong>
                  Requires proof of prior bank complaint, expiry of{" "}
                  {rulesData.bankResponseDays} days (or an unsatisfactory reply), and filing
                  within {rulesData.ombudsmanFilingWindowDays} days thereafter.
                </div>
              </div>
              <p className="receipt-track-note">
                Do not conflate Track A (automatic reversal &amp; conditional ₹
                {rulesData.compensationPerDayInr}/day estimate) with Track B (formal
                grievance &amp; Ombudsman escalation eligibility).
              </p>
            </div>
          </div>
        </section>

        <section className="receipt-section" aria-labelledby="receipt-sec-04">
          <h3 id="receipt-sec-04" className="receipt-section-heading">
            <span className="receipt-section-num">04</span>
            <span>· Result</span>
          </h3>

          {showConditionalEstimateCard ? (
            <div className="receipt-result-card">
              <div className="receipt-result-meta">
                Conditional Statutory Estimate (Subject to Bank / NPCI Verification)
              </div>
              <div className="receipt-result-top">
                <span className="receipt-result-amount">
                  ₹{evaluation.compensationInr.toLocaleString("en-IN")}
                </span>
                <span className="receipt-result-meta">
                  {evaluation.lateDays} {copy.vrOverdueSuffix} · ₹
                  {rulesData.compensationPerDayInr}
                  {copy.vrDrawerPerDaySuffix}
                </span>
              </div>
              <div className="receipt-result-meta">{copy.vrPotentialOnlyNote}</div>
              <div className="receipt-result-meta">
                <strong>{copy.vrRecipientTitle}:</strong> {recipientLabel}
              </div>
            </div>
          ) : (
            <div className="receipt-callout" role="status">
              <h4 className="receipt-callout-title">
                <span>{copy.vrReviewNoticePrefix}</span>
                <span className="mono-code">{evaluation.outcome}</span>
                <span className="badge-tag mono-code">{evaluation.status}</span>
              </h4>

              <p className="receipt-callout-copy">
                {evaluation.explanation.whyApplicableOrNot}
              </p>

              {requiresManualReview && evaluation.compensationInr > 0 && (
                <div className="receipt-condition-row">
                  <strong>Conditional estimate reference (unverified):</strong>{" "}
                  ₹{evaluation.compensationInr.toLocaleString("en-IN")} ({evaluation.lateDays}{" "}
                  {copy.vrOverdueSuffix} at ₹{rulesData.compensationPerDayInr}
                  {copy.vrDrawerPerDaySuffix}) — requires bank / NPCI verification of
                  recipient eligibility and sub-clause applicability; not guaranteed or
                  confirmed payable.
                </div>
              )}

              {evaluation.missingFields.length > 0 && (
                <div className="receipt-missing-list">
                  <span className="badge-tag badge-overdue">{copy.missingInfo}</span>
                  {evaluation.missingFields.map((field) => (
                    <span key={field} className="badge-tag mono-code">
                      {field}
                    </span>
                  ))}
                </div>
              )}

              <div className="receipt-condition-row">
                <strong>{copy.vrRecipientTitle}:</strong> {recipientLabel}
              </div>

              <div className="receipt-condition-row">
                {evaluation.status === "OUT_OF_SCOPE_FRAUD"
                  ? "Separate route required: unauthorized or fraud disputes fall outside the RBI failed-transaction auto-reversal framework."
                  : evaluation.status === "CLOCK_ACTIVE"
                    ? `No delayed-reversal estimate applies while the statutory TAT window is still open. ${copy.vrPotentialOnlyNote}`
                    : `Manual review or missing fact confirmation required before relying on any statutory estimate. ${copy.vrPotentialOnlyNote}`}
              </div>
            </div>
          )}
        </section>

        <section className="receipt-section" aria-labelledby="receipt-sec-05">
          <h3 id="receipt-sec-05" className="receipt-section-heading">
            <span className="receipt-section-num">05</span>
            <span>· What happens next?</span>
          </h3>

          <p className="receipt-next-primary">
            {evaluation.explanation.recommendedNextAction}
          </p>

          <div className="receipt-next-grid">
            <div className="receipt-next-box">
              <strong>Track A · Auto-Reversal &amp; TAT Follow-Up</strong>
              Verify bank statement credit or reversal date against the statutory deadline (
              {evaluation.deadline || copy.vrNotAvailable}) under{" "}
              <span className="mono-code">{evaluation.circular}</span>.
            </div>
            <div className="receipt-next-box secondary">
              <strong>Track B · Bank Grievance &amp; RB-IOS Escalation</strong>
              Submit your written complaint and retain acknowledgment proof. If unresolved
              after {rulesData.bankResponseDays} days (or on unsatisfactory reply), escalate
              under {rulesData.ombudsmanScheme} within {rulesData.ombudsmanFilingWindowDays}{" "}
              days.
            </div>
          </div>
        </section>

        <footer className="receipt-provenance" aria-label="Receipt provenance">
          <div className="receipt-provenance-row">
            <span className="receipt-provenance-label">Evidence provenance</span>
            <div className="receipt-provenance-tags">
              <span className="badge-tag">
                {resolveProvenanceText(fieldProvenance.type, copy)}: {copy.vrFieldChannel}
              </span>
              <span className="badge-tag">
                {resolveProvenanceText(fieldProvenance.date, copy)}: {copy.vrFieldDate}
              </span>
              <span className="badge-tag">
                {resolveProvenanceText(fieldProvenance.amount, copy)}: {copy.vrFieldAmount}
              </span>
              <span className="badge-tag">
                {resolveProvenanceText(fieldProvenance.reversed, copy)}:{" "}
                {copy.vrFieldReversal}
              </span>
            </div>
          </div>

          <div className="receipt-provenance-row">
            <span className="receipt-provenance-label">Missing information</span>
            <div>
              {evaluation.missingFields.length > 0
                ? evaluation.missingFields.join(", ")
                : "None"}
            </div>
          </div>

          <div className="receipt-provenance-row">
            <span className="receipt-provenance-label">Rule assumptions</span>
            {evaluation.assumptions.length > 0 ? (
              <ul className="receipt-assumptions">
                {evaluation.assumptions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <div>None</div>
            )}
          </div>

          <div className="receipt-provenance-row">
            <span className="receipt-provenance-label">Official source</span>
            <div>
              <a
                href={evaluation.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mono-code"
                style={{ color: "var(--accent-emerald)", overflowWrap: "anywhere" }}
              >
                {evaluation.circular} · {evaluation.sourceUrl}
              </a>
            </div>
          </div>
        </footer>
      </article>

      <div className="receipt-actions no-print">
        <div className="receipt-actions-primary">
          <button
            type="button"
            className="btn btn-emerald receipt-action-btn"
            onClick={onBuildLetter}
          >
            <span>Complaint Letter</span>
            <IconArrowRight size={15} />
          </button>

          <button
            type="button"
            className="btn receipt-action-btn"
            onClick={handleJumpToEvidence}
          >
            <IconDocument size={15} />
            <span>Evidence Summary</span>
          </button>
        </div>

        <div className="receipt-actions-secondary">
          <button
            type="button"
            className="btn receipt-action-btn"
            onClick={onEditDetails}
          >
            <IconEdit size={14} />
            <span>{copy.vrEditDetails}</span>
          </button>

          <button
            type="button"
            className="btn receipt-action-btn"
            aria-label={`${copy.vrReadAloudPrefix} (${speechLang})`}
            onClick={onSpeak}
          >
            <IconSpeaker size={14} />
            <span>
              {copy.vrReadAloudPrefix} ({speechLang})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
