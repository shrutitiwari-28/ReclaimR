import { useMemo, useRef, useState } from "react";
import type { ClaimEvaluation, ClaimInput } from "../engine/ruleEngine.ts";
import type { EscalationLevel, LocaleCode } from "../engine/complaintLetter.ts";
import {
  buildRebuttalLetter,
  classifyBankReplyLocally,
  crossCheckBankReply,
  type BankReplyAnalysis,
  type RecommendedNextAction
} from "../engine/disputeCopilot.ts";
import "./DisputeCopilotPanel.css";

interface DisputeCopilotPanelProps {
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  locale: LocaleCode;
  isOnline: boolean;
  t: Record<string, string>;
}

const SAMPLE_REPLIES = [
  {
    label: "Claimed Credited",
    text: "Dear Customer, with reference to SR8472910, our records show the UPI transaction was successfully credited to the beneficiary account. Hence we are closing this request."
  },
  {
    label: "Internal TAT",
    text: "Your failed payment request (CRN551029) is under process. As per our internal TAT, please wait 7 to 10 working days for reconciliation."
  },
  {
    label: "Blamed Merchant",
    text: "Transaction was completed from our end. Please contact the merchant directly for refund or settlement confirmation."
  },
  {
    label: "Generic Closure",
    text: "Your complaint ticket has been closed. We regret the inconvenience caused. No further action is required from our side."
  }
];

function getActionBadgeClass(action: RecommendedNextAction): string {
  switch (action) {
    case "DEMAND_SWITCH_PROOF":
      return "action-badge action-badge--demand";
    case "FILE_RBI_OMBUDSMAN":
      return "action-badge action-badge--ombudsman";
    case "SUBMIT_MISSING_INFO":
      return "action-badge action-badge--info";
    case "ESCALATE_TO_NODAL_OFFICER":
    default:
      return "action-badge action-badge--nodal";
  }
}

export function DisputeCopilotPanel({
  claim,
  evaluation,
  locale,
  isOnline,
  t
}: DisputeCopilotPanelProps) {
  const [replyText, setReplyText] = useState<string>("");
  const [imageBase64, setImageBase64] = useState<string>("");
  const [imageMimeType, setImageMimeType] = useState<string>("image/png");
  const [imageName, setImageName] = useState<string>("");
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>("");
  const [analysis, setAnalysis] = useState<BankReplyAnalysis | null>(null);
  const [rebuttalLevel, setRebuttalLevel] = useState<EscalationLevel>("L1_NODAL");
  const [copied, setCopied] = useState<boolean>(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const crossCheck = useMemo(() => {
    if (!analysis) return null;
    return crossCheckBankReply(analysis, claim, evaluation);
  }, [analysis, claim, evaluation]);

  const rebuttal = useMemo(() => {
    if (!analysis || !crossCheck) return null;
    return buildRebuttalLetter({
      locale,
      level: rebuttalLevel,
      claim,
      evaluation,
      analysis,
      crossCheck
    });
  }, [analysis, crossCheck, locale, rebuttalLevel, claim, evaluation]);

  function handleScreenshotChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageName(file.name);
    setImageMimeType(file.type || "image/png");

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      setImageBase64(b64);
    };
    reader.readAsDataURL(file);
  }

  function clearScreenshot() {
    setImageBase64("");
    setImageName("");
    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  async function handleAnalyze() {
    const trimmed = replyText.trim();
    if (!trimmed && !imageBase64) {
      setNotice("Paste the bank's reply text or attach a screenshot first.");
      return;
    }

    setAnalyzing(true);
    setNotice("");
    setCopied(false);

    if (!isOnline) {
      const localResult = classifyBankReplyLocally(trimmed, locale, claim, evaluation);
      const checked = crossCheckBankReply(localResult, claim, evaluation);
      setAnalysis(localResult);
      setRebuttalLevel(checked.recommendedEscalationLevel);
      setNotice(
        "Offline mode: analyzed using deterministic local classifier & RBI TAT rule cross-check."
      );
      setAnalyzing(false);
      return;
    }

    try {
      const res = await fetch("/api/analyzeReply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          replyText: trimmed || undefined,
          imageBase64: imageBase64 || undefined,
          mimeType: imageBase64 ? imageMimeType : undefined,
          locale,
          claim,
          evaluation
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.analysis && !data.fallbackToLocal) {
          const geminiAnalysis = data.analysis as BankReplyAnalysis;
          const checked = crossCheckBankReply(geminiAnalysis, claim, evaluation);
          setAnalysis(geminiAnalysis);
          setRebuttalLevel(checked.recommendedEscalationLevel);
          setNotice("Analyzed with Gemini Reply Intelligence and cross-checked against Phase 1 RBI rules.");
          setAnalyzing(false);
          return;
        }
      }

      const localResult = classifyBankReplyLocally(trimmed, locale, claim, evaluation);
      const checked = crossCheckBankReply(localResult, claim, evaluation);
      setAnalysis(localResult);
      setRebuttalLevel(checked.recommendedEscalationLevel);
      setNotice(
        "AI endpoint unavailable or unconfigured — used deterministic local classifier & RBI rule cross-check."
      );
    } catch {
      const localResult = classifyBankReplyLocally(trimmed, locale, claim, evaluation);
      const checked = crossCheckBankReply(localResult, claim, evaluation);
      setAnalysis(localResult);
      setRebuttalLevel(checked.recommendedEscalationLevel);
      setNotice(
        "Could not reach /api/analyzeReply — used deterministic local classifier & RBI rule cross-check."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCopyRebuttal() {
    if (!rebuttal) return;
    const fullText = `Subject: ${rebuttal.subject}\n\n${rebuttal.body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice("Clipboard access blocked — please select and copy the draft manually.");
    }
  }

  function handleDownloadRebuttal() {
    if (!rebuttal) return;
    const fullText = `Subject: ${rebuttal.subject}\n\n${rebuttal.body}`;
    const blob = new Blob([fullText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeId = (claim.txnId || "reclaimr").replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `rebuttal_${safeId}_${rebuttalLevel.toLowerCase()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const whatsappUrl = rebuttal
    ? `https://wa.me/?text=${encodeURIComponent(`${rebuttal.subject}\n\n${rebuttal.body}`)}`
    : "#";
  const mailtoUrl = rebuttal
    ? `mailto:?subject=${encodeURIComponent(rebuttal.subject)}&body=${encodeURIComponent(rebuttal.body)}`
    : "#";

  return (
    <section className="editorial-card copilot-stack">
      <div className="section-header no-print">
        <h2 className="section-title">{t.copilotTitle}</h2>
        <p className="section-subtitle">{t.copilotSubtitle}</p>
      </div>

      <div className="copilot-stack no-print">
        <label className="field">
          <span className="field-label">{t.copilotInputLabel}</span>
          <textarea
            className="copilot-textarea"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={t.copilotInputPlaceholder}
          />
        </label>

        <div className="copilot-presets">
          <span className="copilot-preset-label">Sample replies:</span>
          {SAMPLE_REPLIES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              className="preset-chip"
              onClick={() => setReplyText(sample.text)}
            >
              {sample.label}
            </button>
          ))}
        </div>

        <div className="copilot-upload-box">
          <span className="field-label">{t.copilotUploadLabel}</span>
          <input
            ref={fileRef}
            className="file-input"
            type="file"
            accept="image/*"
            onChange={handleScreenshotChange}
          />
          {imageName && (
            <div className="copilot-file-meta">
              <span>Attached: {imageName}</span>
              <button type="button" className="copilot-clear-btn" onClick={clearScreenshot}>
                Remove
              </button>
            </div>
          )}
        </div>

        <div className="action-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleAnalyze}
            disabled={analyzing}
          >
            {analyzing ? t.copilotAnalyzing : t.copilotAnalyzeBtn}
          </button>
        </div>

        {notice && (
          <p role="status" className="status-banner">
            {notice}
          </p>
        )}
      </div>

      {analysis && crossCheck && rebuttal && (
        <div className="copilot-stack">
          <div className="copilot-summary-bar no-print">
            <div className="copilot-tag-group">
              <span className="result-status-badge badge--warning">
                {analysis.bankReasonCategory}
              </span>
              <span className="copilot-source-tag">
                {analysis.source === "gemini" ? "Gemini + RBI Rules" : "Deterministic Local + RBI Rules"}
              </span>
            </div>
            <span className={getActionBadgeClass(crossCheck.recommendedAction)}>
              Next: {crossCheck.recommendedAction}
            </span>
          </div>

          <div className="copilot-jargon-card no-print">
            <span className="copilot-subhead">{t.copilotJargonHeading}</span>
            <p className="copilot-jargon-text">{analysis.jargonDecoded}</p>
          </div>

          <div className="copilot-rule-box no-print">
            <span className="copilot-subhead">{t.copilotActionHeading}</span>
            <p className="copilot-clause-meta">
              {crossCheck.circular} · Deadline: {crossCheck.deadline ?? "N/A"} · Late:{" "}
              {crossCheck.lateDays} day(s) · Compensation: ₹{crossCheck.compensationInr}
            </p>
            <p className="copilot-counter-arg">{crossCheck.deterministicCounterArgument}</p>
          </div>

          <div className="copilot-two-col no-print">
            <div className="copilot-panel-box copilot-panel-box--alert">
              <span className="copilot-subhead">{t.copilotContradictionsHeading}</span>
              <ul className="copilot-list">
                {crossCheck.contradictions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="copilot-panel-box">
              <span className="copilot-subhead">{t.copilotProofHeading}</span>
              <ul className="copilot-list">
                {crossCheck.requiredDocumentaryProof.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {analysis.bankClaimedFacts.length > 0 && (
            <div className="copilot-panel-box no-print">
              <span className="copilot-subhead">{t.copilotFactsHeading}</span>
              <ul className="copilot-list">
                {analysis.bankClaimedFacts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="copilot-stack">
            <div className="section-header no-print">
              <h3 className="section-title">{t.copilotRebuttalHeading}</h3>
            </div>

            <div className="action-row no-print">
              <button
                type="button"
                className={`btn ${rebuttalLevel === "L1_NODAL" ? "btn-active" : "btn-secondary"}`}
                onClick={() => setRebuttalLevel("L1_NODAL")}
              >
                Level 1: Bank Nodal Officer
              </button>
              <button
                type="button"
                className={`btn ${rebuttalLevel === "L2_OMBUDSMAN" ? "btn-active" : "btn-secondary"}`}
                onClick={() => setRebuttalLevel("L2_OMBUDSMAN")}
              >
                Level 2: RBI Ombudsman (cms.rbi.org.in)
              </button>
            </div>

            <div className="letter-sheet">
              <p className="letter-subject">
                <strong>Subject:</strong> {rebuttal.subject}
              </p>
              <pre className="letter-body">{rebuttal.body}</pre>
            </div>

            <div className="action-row no-print">
              <button type="button" className="btn btn-primary" onClick={handleCopyRebuttal}>
                {copied ? t.copilotCopied : t.copilotCopyBtn}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleDownloadRebuttal}>
                {t.copilotDownloadBtn}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                Print / Save as PDF
              </button>
              <a className="btn btn-secondary" href={whatsappUrl} target="_blank" rel="noreferrer">
                Share via WhatsApp
              </a>
              <a className="btn btn-secondary" href={mailtoUrl}>
                Open Email Client
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default DisputeCopilotPanel;
