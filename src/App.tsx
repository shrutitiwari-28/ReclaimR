import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import "./styles/tokens.css";
import en from "./i18n/en.json";
import hi from "./i18n/hi.json";
import mr from "./i18n/mr.json";
import {
  evaluateClaim,
  type ClaimInput
} from "./engine/ruleEngine.ts";
import { FAILED_TRANSACTION_RULES } from "./regulatory/datasets/failedTransactionRules.ts";
import {
  buildComplaintLetter,
  type EscalationLevel,
  type LocaleCode
} from "./engine/complaintLetter.ts";
import {
  drainQueuedExtractionJobs,
  enqueueExtractionJob,
  getQueuedExtractionJobs,
  listDraftClaims,
  purgeLegacyDiskQueue,
  saveDraftClaim
} from "./engine/offlineQueue.ts";
import {
  reconcileExtraction,
  requestExtraction,
  type ExtractionConflict
} from "./engine/extractionReconciler.ts";
import { LandingView } from "./components/LandingView.tsx";
import {
  EvidenceAndHistory,
  type FieldProvenance,
  type ProvenanceAuditEntry
} from "./components/EvidenceAndHistory.tsx";

const ClaimWorkspace = lazy(() =>
  import("./components/ClaimWorkspace.tsx").then((m) => ({
    default: m.ClaimWorkspace
  }))
);
const VerificationResults = lazy(() =>
  import("./components/VerificationResults.tsx").then((m) => ({
    default: m.VerificationResults
  }))
);
const ComplaintCenter = lazy(() =>
  import("./components/ComplaintCenter.tsx").then((m) => ({
    default: m.ComplaintCenter
  }))
);

const LARGE_TEXT_KEY = "reclaimr_large_text";

const LOCALES: Record<LocaleCode, Record<string, string>> = { en, hi, mr };

const SPEECH_LANG: Record<LocaleCode, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN"
};

const INITIAL_PROVENANCE: Record<string, FieldProvenance> = {
  bank: "manual",
  type: "manual",
  date: "manual",
  amount: "manual",
  txnId: "manual",
  reversed: "manual"
};

function formatAuditTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function App() {
  const [locale, setLocale] = useState<LocaleCode>("en");
  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(LARGE_TEXT_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [step, setStep] = useState<"home" | "upload" | "confirm" | "result" | "letter">("home");
  const [level, setLevel] = useState<EscalationLevel>("L1_NODAL");
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [drafts, setDrafts] = useState<Record<string, ClaimInput>>({});
  const [savedAtMap, setSavedAtMap] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState<boolean>(false);
  const [confidenceMap, setConfidenceMap] = useState<Record<string, number>>({});
  const [fieldProvenance, setFieldProvenance] =
    useState<Record<string, FieldProvenance>>(INITIAL_PROVENANCE);
  const [provenanceHistory, setProvenanceHistory] = useState<ProvenanceAuditEntry[]>([]);
  const [extractionConflicts, setExtractionConflicts] = useState<ExtractionConflict[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [statusTone, setStatusTone] = useState<"info" | "warn">("info");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [claim, setClaim] = useState<ClaimInput>({
    type: "UPI_P2P",
    date: "2026-12-10",
    amount: 2500,
    bank: "HDFC Bank",
    txnId: "",
    senderDebited: true,
    beneficiaryCredited: false,
    unauthorizedFraud: false,
    reversed: "no",
    reversalDate: "",
    compensationCredited: false,
    asOfDate: "2026-12-16"
  });

  // Live refs so async extraction & reconnect handlers never overwrite newer user edits
  const claimRef = useRef<ClaimInput>(claim);
  const provenanceRef = useRef<Record<string, FieldProvenance>>(fieldProvenance);
  const manuallyEditedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    document.documentElement.classList.toggle("large-text", largeText);
    try {
      localStorage.setItem(LARGE_TEXT_KEY, largeText ? "1" : "0");
    } catch {
      // Ignore storage failures in private browsing
    }
  }, [largeText]);

  useEffect(() => {
    claimRef.current = claim;
  }, [claim]);

  useEffect(() => {
    provenanceRef.current = fieldProvenance;
  }, [fieldProvenance]);

  const t = LOCALES[locale];
  const evaluation = useMemo(() => evaluateClaim(claim), [claim]);
  const ruleStatusLabel = useMemo(() => {
    const matched = evaluation.ruleId
      ? FAILED_TRANSACTION_RULES.find((r) => r.ruleId === evaluation.ruleId)
      : undefined;
    if (
      evaluation.outcome === "MANUAL_REVIEW_REQUIRED" ||
      evaluation.status === "MANUAL_REVIEW_REQUIRED" ||
      matched?.manualReviewReasonIfAny
    ) {
      return "Requires Manual Review";
    }
    if (evaluation.outcome === "INSUFFICIENT_EVIDENCE") {
      return "Insufficient Evidence";
    }
    if (
      evaluation.outcome === "POSSIBLE_UNAUTHORISED_TXN_SEPARATE_ASSESSMENT" ||
      evaluation.outcome === "OUTSIDE_VERIFIED_RULE_SCOPE"
    ) {
      return "Outside TAT Rule Scope";
    }
    return matched ? `Rule Status: ${matched.verificationStatus}` : "Requires Manual Review";
  }, [evaluation]);

  const letter = useMemo(
    () =>
      buildComplaintLetter({
        locale,
        level,
        claim,
        evaluation
      }),
    [locale, level, claim, evaluation]
  );

  function setNotice(msg: string, tone: "info" | "warn" = "info") {
    setStatusMessage(msg);
    setStatusTone(tone);
  }

  function applyExtractionResult(
    parsed: Awaited<ReturnType<typeof requestExtraction>>["data"]
  ) {
    setConfidenceMap(parsed.confidence);
    const reconciled = reconcileExtraction({
      currentClaim: claimRef.current,
      currentProvenance: provenanceRef.current,
      manuallyEditedFields: manuallyEditedRef.current,
      extracted: parsed,
      auditTime: formatAuditTime()
    });

    claimRef.current = reconciled.nextClaim;
    provenanceRef.current = reconciled.nextProvenance;
    setClaim(reconciled.nextClaim);
    setFieldProvenance(reconciled.nextProvenance);
    if (reconciled.newAuditEntries.length > 0) {
      setProvenanceHistory((prev) => [...prev, ...reconciled.newAuditEntries]);
    }
    setExtractionConflicts(reconciled.conflicts);
    return reconciled;
  }

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void (async () => {
        const pending = await getQueuedExtractionJobs();
        if (pending.length === 0) return;

        setExtracting(true);
        const summary = await drainQueuedExtractionJobs(async (job) => {
          const result = await requestExtraction({
            imageBase64: job.imageBase64,
            mimeType: job.mimeType
          });
          if (result.ok) {
            applyExtractionResult(result.data);
          }
          return { ok: result.ok, retryable: result.retryable };
        });
        setExtracting(false);
        setQueuedCount(summary.remaining);

        if (summary.processed > 0) {
          setNotice(
            `Reconnected: synced ${summary.processed} in-memory screenshot job(s). Review extracted fields before calculating.`,
            summary.failed > 0 ? "warn" : "info"
          );
        } else if (summary.failed > 0) {
          setNotice(
            "Reconnected, but extraction service failed to process queued screenshot(s). Confirm or enter details manually.",
            "warn"
          );
        }
      })();
    };

    const onOffline = () => {
      setIsOnline(false);
      setNotice(
        "Offline mode: screenshot uploads will queue in memory only (never stored on disk) until reconnect.",
        "warn"
      );
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    void (async () => {
      await purgeLegacyDiskQueue();
      try {
        const existingDrafts = await listDraftClaims<ClaimInput>();
        setDrafts(existingDrafts);
        const jobs = await getQueuedExtractionJobs();
        setQueuedCount(jobs.length);
      } catch {
        setNotice("Local browser storage unavailable — drafts will remain in memory for this session.", "warn");
      }
    })();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  function handleChangeClaim(updated: ClaimInput, changedField?: string) {
    claimRef.current = updated;
    setClaim(updated);
    if (!changedField) return;

    manuallyEditedRef.current.add(changedField);
    setExtractionConflicts((prev) => prev.filter((c) => c.field !== changedField));

    const prevState = provenanceRef.current[changedField] ?? "manual";
    if (prevState === "extracted") {
      const nextProv: Record<string, FieldProvenance> = {
        ...provenanceRef.current,
        [changedField]: "confirmed"
      };
      provenanceRef.current = nextProv;
      setFieldProvenance(nextProv);
      setProvenanceHistory((prev) => [
        ...prev,
        { field: changedField, action: "corrected", at: formatAuditTime() }
      ]);
    } else if (prevState === "confirmed") {
      const nextProv: Record<string, FieldProvenance> = {
        ...provenanceRef.current,
        [changedField]: "manual"
      };
      provenanceRef.current = nextProv;
      setFieldProvenance(nextProv);
    }
  }

  function handleConfirmField(field: string) {
    const nextProv: Record<string, FieldProvenance> = {
      ...provenanceRef.current,
      [field]: "confirmed"
    };
    provenanceRef.current = nextProv;
    setFieldProvenance(nextProv);
    setProvenanceHistory((prev) => [
      ...prev,
      { field, action: "confirmed", at: formatAuditTime() }
    ]);
  }

  function handleConfirmAllFields() {
    const fields = ["bank", "type", "date", "amount", "txnId", "reversed"];
    const at = formatAuditTime();
    const newlyConfirmed = fields.filter((f) => provenanceRef.current[f] !== "confirmed");
    if (newlyConfirmed.length === 0) {
      setNotice("All reviewed fields are already marked User-Confirmed.");
      return;
    }
    const nextProv = { ...provenanceRef.current };
    for (const f of newlyConfirmed) nextProv[f] = "confirmed";
    provenanceRef.current = nextProv;
    setFieldProvenance(nextProv);
    setProvenanceHistory((prev) => [
      ...prev,
      ...newlyConfirmed.map((field) => ({ field, action: "confirmed" as const, at }))
    ]);
    setNotice(`Confirmed ${newlyConfirmed.length} field(s) in Evidence Ledger.`);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setPreviewUrl(dataUrl);
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      if (!base64) return;

      if (!navigator.onLine) {
        await enqueueExtractionJob({
          id: `job_${Date.now()}`,
          imageBase64: base64,
          mimeType: file.type || "image/png",
          createdAt: new Date().toISOString()
        });
        const jobs = await getQueuedExtractionJobs();
        setQueuedCount(jobs.length);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setNotice(
          "Offline: screenshot queued in memory only (not saved to disk) for sync on reconnect. Confirm or enter fields below.",
          "warn"
        );
        setStep("confirm");
        return;
      }

      setExtracting(true);
      setStatusMessage("");
      try {
        const result = await requestExtraction({
          imageBase64: base64,
          mimeType: file.type || "image/png"
        });

        if (!result.ok) {
          setNotice(result.errorMessage ?? "Extraction unavailable — enter details manually.", "warn");
          return;
        }

        const reconciled = applyExtractionResult(result.data);
        if (reconciled.conflicts.length > 0) {
          setNotice(
            `Extraction finished with ${reconciled.conflicts.length} conflict(s) against your confirmed/edited fields. Your existing values were kept.`,
            "warn"
          );
        } else if (result.data.fallbackToManual || reconciled.appliedFields.length === 0) {
          setNotice(
            "Automatic extraction could not read all fields — confirm or enter details manually.",
            "warn"
          );
        } else {
          setNotice(
            "Extracted candidate fields in memory (unconfirmed). Review and confirm before calculating.",
            "info"
          );
        }
      } finally {
        setExtracting(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setStep("confirm");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDraft() {
    const id = claim.txnId?.trim() || `claim_${Date.now()}`;
    try {
      await saveDraftClaim(id, claim);
      const updated = await listDraftClaims<ClaimInput>();
      setDrafts(updated);
      setSavedAtMap((prev) => ({
        ...prev,
        [id]: formatAuditTime()
      }));
      setNotice(`Saved draft "${id}" to Claim History.`);
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : "Could not persist draft to IndexedDB in this browser session.",
        "warn"
      );
    }
  }

  function handleEditDraft(id: string, draftClaim: ClaimInput) {
    claimRef.current = { ...draftClaim };
    setClaim({ ...draftClaim });
    setStep("confirm");
    setNotice(`Loaded "${id}" for editing. Prior evidence audit trail preserved.`);
  }

  function handleOpenLetterForDraft(id: string, draftClaim: ClaimInput) {
    claimRef.current = { ...draftClaim };
    setClaim({ ...draftClaim });
    setStep("letter");
    setNotice(`Prepared complaint letter for "${id}".`);
  }

  async function handleCopyLetter() {
    const fullText = `${letter.subject}\n\n${letter.body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setNotice("Complaint letter copied to clipboard.");
    } catch {
      setNotice("Clipboard blocked by browser — select and copy the letter text below.", "warn");
    }
  }

  function handleDownloadPdf() {
    window.print();
  }

  function speakSummary() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const spoken =
      locale === "hi"
        ? `स्थिति: ${evaluation.status}. देरी के दिन: ${evaluation.lateDays}. संभावित अनुमानित मुआवज़ा: ${evaluation.compensationInr} रुपये, बैंक सत्यापन के अधीन.`
        : locale === "mr"
          ? `स्थिती: ${evaluation.status}. विलंब दिवस: ${evaluation.lateDays}. संभाव्य अंदाजित भरपाई: ${evaluation.compensationInr} रुपये, बँक पडताळणीच्या अधीन.`
          : `Status: ${evaluation.status}. Late days: ${evaluation.lateDays}. Potential estimated compensation: ${evaluation.compensationInr} rupees, subject to bank verification.`;
    const utter = new SpeechSynthesisUtterance(spoken);
    utter.lang = SPEECH_LANG[locale];
    window.speechSynthesis.speak(utter);
  }

  const mailtoUrl = `mailto:?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(
    letter.body
  )}`;

  return (
    <div className="app-container">
      <header className="topbar no-print">
        <button type="button" className="brand-mark" onClick={() => setStep("home")}>
          <span className="brand-badge">R</span>
          <span className="brand-name">{t.appTitle}</span>
        </button>

        <div className="topbar-actions">
          <span className="status-chip">
            <span className={`status-dot ${isOnline ? "" : "offline"}`} />
            {isOnline ? "Online" : "Offline"} · Queue {queuedCount}
          </span>

          <button type="button" className="btn" onClick={handleSaveDraft}>
            Save Draft
          </button>

          <button
            type="button"
            className="btn text-scale-btn"
            aria-pressed={largeText}
            aria-label={largeText ? "Switch to standard text size" : "Switch to large text size"}
            onClick={() => setLargeText((prev) => !prev)}
          >
            {largeText ? "A+" : "A"}
          </button>

          <div className="lang-group" role="group" aria-label="Interface language">
            {(["en", "hi", "mr"] as LocaleCode[]).map((code) => (
              <button
                key={code}
                type="button"
                className={`lang-btn ${locale === code ? "active" : ""}`}
                aria-pressed={locale === code}
                aria-label={`Switch interface language to ${code.toUpperCase()}`}
                onClick={() => setLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      <nav className="stepper-nav no-print" aria-label="Claim workflow steps">
        {(
          [
            { key: "upload", num: "1", label: "Upload Evidence" },
            { key: "confirm", num: "2", label: "Confirm Facts" },
            { key: "result", num: "3", label: "TAT Result" },
            { key: "letter", num: "4", label: "Complaint Letter" }
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            className={`step-tab ${step === item.key ? "active" : ""}`}
            aria-current={step === item.key ? "step" : undefined}
            onClick={() => setStep(item.key)}
          >
            <span className="step-num">{item.num}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {statusMessage && (
        <div role="status" className={`notice-banner no-print ${statusTone === "warn" ? "warn" : ""}`}>
          {statusMessage}
        </div>
      )}

      {extractionConflicts.length > 0 && (
        <div role="alert" className="notice-banner warn no-print">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>Extraction Conflict — User Values Preserved:</strong>
            <button
              type="button"
              className="btn"
              style={{ padding: "3px 9px", fontSize: 11 }}
              onClick={() => setExtractionConflicts([])}
            >
              Dismiss
            </button>
          </div>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {extractionConflicts.map((c) => (
              <li key={c.field}>
                <span className="mono-code">{c.field}</span>: kept{" "}
                <strong>{c.currentValue}</strong> ({c.reason === "confirmed" ? "User-Confirmed" : "Manually Edited"}),
                ignored extracted value <strong>{c.extractedValue}</strong>.
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === "home" && (
        <LandingView
          onStartClaim={() => setStep("upload")}
          onJumpConfirm={() => setStep("confirm")}
        />
      )}

      <Suspense fallback={<section className="panel" aria-busy="true">Loading view…</section>}>
        {(step === "upload" || step === "confirm") && (
          <ClaimWorkspace
            mode={step}
            claim={claim}
            t={t}
            previewUrl={previewUrl}
            extracting={extracting}
            confidenceMap={confidenceMap}
            fieldProvenance={fieldProvenance}
            fileInputRef={fileInputRef}
            onFileChange={handleFileChange}
            onSkipToConfirm={() => setStep("confirm")}
            onChangeClaim={handleChangeClaim}
            onConfirmField={handleConfirmField}
            onConfirmAllFields={handleConfirmAllFields}
            onSaveDraft={handleSaveDraft}
            onEvaluate={() => setStep("result")}
          />
        )}

        {step === "result" && (
          <VerificationResults
            claim={claim}
            evaluation={evaluation}
            locale={locale}
            fieldProvenance={fieldProvenance}
            speechLang={SPEECH_LANG[locale]}
            onEditDetails={() => setStep("confirm")}
            onSpeak={speakSummary}
            onBuildLetter={() => setStep("letter")}
          />
        )}

        {step === "letter" && (
          <ComplaintCenter
            locale={locale}
            level={level}
            subject={letter.subject}
            body={letter.body}
            onChangeLocale={setLocale}
            onChangeLevel={setLevel}
            onEditLetterDetails={() => setStep("confirm")}
            onDownloadPdf={handleDownloadPdf}
            onCopyLetter={handleCopyLetter}
            onSaveDraft={handleSaveDraft}
            mailtoUrl={mailtoUrl}
          />
        )}
      </Suspense>

      <EvidenceAndHistory
        claim={claim}
        circular={evaluation.circular}
        ruleStatusLabel={ruleStatusLabel}
        fieldProvenance={fieldProvenance}
        provenanceHistory={provenanceHistory}
        savedAtMap={savedAtMap}
        drafts={drafts}
        onEditDraft={handleEditDraft}
        onOpenLetterForDraft={handleOpenLetterForDraft}
      />

      <footer className="app-footer no-print">
        <p>{t.disclaimer}</p>
      </footer>
    </div>
  );
}

export default App;
