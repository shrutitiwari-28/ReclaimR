import { useEffect, useMemo, useRef, useState } from "react";
import "./styles/tokens.css";
import en from "./i18n/en.json";
import hi from "./i18n/hi.json";
import mr from "./i18n/mr.json";
import {
  evaluateClaim,
  type ClaimInput,
} from "./engine/ruleEngine.ts";
import {
  buildComplaintLetter,
  type EscalationLevel,
  type LocaleCode
} from "./engine/complaintLetter.ts";
import {
  enqueueExtractionJob,
  getQueuedExtractionJobs,
  listDraftClaims,
  saveDraftClaim
} from "./engine/offlineQueue.ts";
import type { RawEvidenceInput } from "./evidence/ingestion/ingestionService.ts";
import type { RawExtractionHints } from "./evidence/extraction/extractionService.ts";
import type {
  EvidenceItem,
  ExtractedTransactionFields,
  FieldProvenanceRecord
} from "./evidence/schemas/evidenceTypes.ts";
import {
  computeEvidenceSnapshot,
  confirmFieldAndReconcile,
  correctFieldAndReconcile,
  ingestAndExtractBatch,
  loadEvidenceSessionState,
  mergeReconciledIntoClaim,
  saveEvidenceSessionState
} from "./evidence/evidenceWorkspaceService.ts";
import { LandingView } from "./components/LandingView.tsx";
import { ClaimWorkspace } from "./components/ClaimWorkspace.tsx";
import { VerificationResults } from "./components/VerificationResults.tsx";
import { ComplaintCenter } from "./components/ComplaintCenter.tsx";
import { EvidenceAndHistory } from "./components/EvidenceAndHistory.tsx";

const LOCALES: Record<LocaleCode, Record<string, string>> = { en, hi, mr };

const SPEECH_LANG: Record<LocaleCode, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN"
};

export function App() {
  const [locale, setLocale] = useState<LocaleCode>("en");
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
  const [extractedFields, setExtractedFields] = useState<Record<string, boolean>>({});
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [statusTone, setStatusTone] = useState<"info" | "warn">("info");

  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>([]);
  const [extractionsByEvidenceId, setExtractionsByEvidenceId] = useState<
    Record<string, ExtractedTransactionFields>
  >({});
  const [provenanceRecords, setProvenanceRecords] = useState<FieldProvenanceRecord[]>([]);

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
    asOfDate: (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; })()
  });

  const t = LOCALES[locale];
  const evaluation = useMemo(() => evaluateClaim(claim), [claim]);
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

  const evidenceSnapshot = useMemo(
    () =>
      computeEvidenceSnapshot({
        items: evidenceItems,
        extractionsByEvidenceId,
        provenanceRecords,
        paymentMethodHint: claim.type
      }),
    [evidenceItems, extractionsByEvidenceId, provenanceRecords, claim.type]
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    void (async () => {
      const existingDrafts = await listDraftClaims<ClaimInput>();
      setDrafts(existingDrafts);
      const jobs = await getQueuedExtractionJobs();
      setQueuedCount(jobs.length);

      const savedSession = await loadEvidenceSessionState();
      if (savedSession) {
        setEvidenceItems(savedSession.items);
        setExtractionsByEvidenceId(savedSession.extractionsByEvidenceId);
        setProvenanceRecords(savedSession.provenanceRecords);
      }
    })();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  async function persistEvidence(
    nextItems: EvidenceItem[],
    nextExtractions: Record<string, ExtractedTransactionFields>,
    nextProvenance: FieldProvenanceRecord[]
  ) {
    setEvidenceItems(nextItems);
    setExtractionsByEvidenceId(nextExtractions);
    setProvenanceRecords(nextProvenance);
    await saveEvidenceSessionState({
      items: nextItems,
      extractionsByEvidenceId: nextExtractions,
      provenanceRecords: nextProvenance,
      userTimelineEvents: []
    });
  }

  function setNotice(msg: string, tone: "info" | "warn" = "info") {
    setStatusMessage(msg);
    setStatusTone(tone);
  }

  async function readFileAsBytes(file: File): Promise<Uint8Array> {
    if (typeof file.arrayBuffer === "function") {
      const buf = await file.arrayBuffer();
      return new Uint8Array(buf);
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result;
        if (res instanceof ArrayBuffer) resolve(new Uint8Array(res));
        else resolve(new TextEncoder().encode(String(res || "")));
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  }

  async function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setExtracting(true);
    setStatusMessage("");
    const rawInputs: RawEvidenceInput[] = [];
    const hintsByIndex: Record<number, RawExtractionHints> = {};
    const confidenceByIndex: Record<number, Partial<Record<string, number | null>>> = {};
    let latestPreview: string | null = null;
    let fallbackNeeded = false;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const bytes = await readFileAsBytes(file);
        const isText = file.type.startsWith("text/") || file.name.toLowerCase().endsWith(".txt");
        const text = isText ? new TextDecoder().decode(bytes) : undefined;
        rawInputs.push({
          fileName: file.name,
          mimeType: file.type,
          bytes,
          text
        });

        if (file.type.startsWith("image/")) {
          const dataUrl = await readFileAsDataUrl(file);
          latestPreview = dataUrl;
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";

          if (!navigator.onLine && base64) {
            await enqueueExtractionJob({
              id: `job_${Date.now()}_${i}`,
              imageBase64: base64,
              mimeType: file.type || "image/png",
              createdAt: new Date().toISOString()
            });
            fallbackNeeded = true;
          } else if (base64) {
            try {
              const res = await fetch("/api/extract", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  imageBase64: base64,
                  mimeType: file.type || "image/png"
                })
              });
              const data = await res.json();
              setConfidenceMap(data.confidence ?? {});
              const detected: Record<string, boolean> = {};
              if (data.type) detected.type = true;
              if (data.date) detected.date = true;
              if (typeof data.amount === "number") detected.amount = true;
              if (data.bank) detected.bank = true;
              if (data.txn_id) detected.txnId = true;
              setExtractedFields((prev) => ({ ...prev, ...detected }));

              hintsByIndex[i] = {
                amount: typeof data.amount === "number" ? data.amount : null,
                transactionDate: data.date ?? null,
                transactionId: data.txn_id ?? null,
                paymentMethod: data.type ?? null,
                bankOrProvider: data.bank ?? null,
                extractionMethod: "GEMINI_VISION"
              };
              confidenceByIndex[i] = {
                amountInr: typeof data.confidence?.amount === "number" ? data.confidence.amount : null,
                transactionDate: typeof data.confidence?.date === "number" ? data.confidence.date : null,
                paymentMethod: typeof data.confidence?.type === "number" ? data.confidence.type : null
              };
              if (data.fallbackToManual) fallbackNeeded = true;
            } catch {
              fallbackNeeded = true;
            }
          }
        }
      }

      if (latestPreview) setPreviewUrl(latestPreview);
      const jobs = await getQueuedExtractionJobs();
      setQueuedCount(jobs.length);

      const snap = await ingestAndExtractBatch({
        inputs: rawInputs,
        existingItems: evidenceItems,
        existingExtractions: extractionsByEvidenceId,
        existingProvenance: provenanceRecords,
        paymentMethodHint: claim.type,
        hintsByIndex,
        confidenceByIndex
      });

      await persistEvidence(snap.items, snap.extractionsByEvidenceId, snap.provenanceRecords);
      setClaim((prev) => mergeReconciledIntoClaim(prev, snap.reconciliation));

      if (snap.rejected.length > 0) {
        setNotice(
          `Ingested ${snap.items.length - evidenceItems.length} item(s); skipped ${snap.rejected.length}: ${snap.rejected.map((r) => `${r.sourceName} (${r.reason})`).join("; ")}`,
          "warn"
        );
      } else if (fallbackNeeded || !navigator.onLine) {
        setNotice(
          "Evidence saved with manual confirmation fallback where automatic extraction was unavailable.",
          "warn"
        );
      } else {
        setNotice("Ingested evidence, extracted fields, and updated reconciliation.");
      }
    } finally {
      setExtracting(false);
      setStep("confirm");
    }
  }

  async function handleAddPastedText(text: string, label?: string) {
    const snap = await ingestAndExtractBatch({
      inputs: [{ fileName: label || "Pasted SMS / Email", text }],
      existingItems: evidenceItems,
      existingExtractions: extractionsByEvidenceId,
      existingProvenance: provenanceRecords,
      paymentMethodHint: claim.type
    });
    await persistEvidence(snap.items, snap.extractionsByEvidenceId, snap.provenanceRecords);
    setClaim((prev) => mergeReconciledIntoClaim(prev, snap.reconciliation));
    setNotice("Ingested pasted text and updated reconciliation.");
    setStep("confirm");
  }

  async function handleConfirmProvenanceField(evidenceId: string, fieldPath: string) {
    const snap = confirmFieldAndReconcile({
      items: evidenceItems,
      extractionsByEvidenceId,
      provenanceRecords,
      evidenceId,
      fieldPath,
      paymentMethodHint: claim.type
    });
    await persistEvidence(snap.items, snap.extractionsByEvidenceId, snap.provenanceRecords);
    setClaim((prev) => mergeReconciledIntoClaim(prev, snap.reconciliation));
    setNotice(`Confirmed ${fieldPath} and re-ran reconciliation.`);
  }

  async function handleCorrectProvenanceField(
    evidenceId: string,
    fieldPath: string,
    nextNormalisedValue: unknown,
    note?: string
  ) {
    const snap = correctFieldAndReconcile({
      items: evidenceItems,
      extractionsByEvidenceId,
      provenanceRecords,
      evidenceId,
      fieldPath,
      nextNormalisedValue,
      note,
      paymentMethodHint: claim.type
    });
    await persistEvidence(snap.items, snap.extractionsByEvidenceId, snap.provenanceRecords);
    setClaim((prev) => mergeReconciledIntoClaim(prev, snap.reconciliation));
    setNotice(`Updated ${fieldPath} (history preserved) and re-ran reconciliation.`);
  }

  function handleExportEvidenceJson() {
    const blob = new Blob([evidenceSnapshot.summaryJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reclaimr-evidence-summary.json";
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Exported traceable evidence summary JSON.");
  }

  function handlePrintEvidenceSummary() {
    window.print();
  }

  async function handleSaveDraft() {
    const id = claim.txnId?.trim() || `claim_${Date.now()}`;
    await saveDraftClaim(id, claim);
    await saveEvidenceSessionState({
      items: evidenceItems,
      extractionsByEvidenceId,
      provenanceRecords,
      userTimelineEvents: []
    });
    const updated = await listDraftClaims<ClaimInput>();
    setDrafts(updated);
    setSavedAtMap((prev) => ({
      ...prev,
      [id]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    }));
    setNotice(`Saved draft "${id}" to Claim History.`);
  }

  function handleEditDraft(id: string, draftClaim: ClaimInput) {
    setClaim({ ...draftClaim, asOfDate: (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; })() });
    setStep("confirm");
    setNotice(`Loaded "${id}" for editing.`);
  }

  function handleOpenLetterForDraft(id: string, draftClaim: ClaimInput) {
    setClaim({ ...draftClaim, asOfDate: (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; })() });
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
        ? `स्थिति: ${evaluation.status}. देरी के दिन: ${evaluation.lateDays}. देय मुआवज़ा: ${evaluation.compensationInr} रुपये.`
        : locale === "mr"
          ? `स्थिती: ${evaluation.status}. विलंब दिवस: ${evaluation.lateDays}. देय भरपाई: ${evaluation.compensationInr} रुपये.`
          : `Status: ${evaluation.status}. Late days: ${evaluation.lateDays}. Compensation due: ${evaluation.compensationInr} rupees.`;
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
          <span>
            <span className="brand-name">{t.appTitle}</span>
            <span className="brand-sub">{t.tagline}</span>
          </span>
        </button>

        <div className="topbar-actions">
          <span className="status-chip">
            <span className={`status-dot ${isOnline ? "" : "offline"}`} />
            {isOnline ? "Online" : "Offline"} · Queue {queuedCount}
          </span>

          <button type="button" className="btn" onClick={handleSaveDraft}>
            Save Draft
          </button>

          <div className="lang-group" aria-label="Interface language">
            {(["en", "hi", "mr"] as LocaleCode[]).map((code) => (
              <button
                key={code}
                type="button"
                className={`lang-btn ${locale === code ? "active" : ""}`}
                onClick={() => setLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      <p className="disclaimer-strip no-print">{t.disclaimer}</p>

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

      {step === "home" && (
        <LandingView
          onStartClaim={() => setStep("upload")}
          onJumpConfirm={() => setStep("confirm")}
        />
      )}

      {(step === "upload" || step === "confirm") && (
        <ClaimWorkspace
          mode={step}
          claim={claim}
          t={t}
          previewUrl={previewUrl}
          extracting={extracting}
          confidenceMap={confidenceMap}
          extractedFields={extractedFields}
          fileInputRef={fileInputRef}
          onFileChange={handleFileChange}
          onAddPastedText={handleAddPastedText}
          evidenceItems={evidenceItems}
          extractionsByEvidenceId={extractionsByEvidenceId}
          provenanceRecords={provenanceRecords}
          checklist={evidenceSnapshot.checklist}
          onConfirmField={handleConfirmProvenanceField}
          onCorrectField={handleCorrectProvenanceField}
          onSkipToConfirm={() => setStep("confirm")}
          onChangeClaim={(next) => setClaim(next)}
          onSaveDraft={handleSaveDraft}
          onEvaluate={() => setStep("result")}
        />
      )}

      {step === "result" && (
        <VerificationResults
          claim={claim}
          evaluation={evaluation}
          locale={locale}
          extractedFields={extractedFields}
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

      <EvidenceAndHistory
        claim={claim}
        circular={evaluation.circular}
        extractedFields={extractedFields}
        evidenceItems={evidenceItems}
        reconciliation={evidenceSnapshot.reconciliation}
        timeline={evidenceSnapshot.timeline}
        summaryExport={evidenceSnapshot.summaryExport}
        onExportEvidenceJson={handleExportEvidenceJson}
        onPrintEvidenceSummary={handlePrintEvidenceSummary}
        savedAtMap={savedAtMap}
        drafts={drafts}
        onEditDraft={handleEditDraft}
        onOpenLetterForDraft={handleOpenLetterForDraft}
      />
    </div>
  );
}

export default App;
