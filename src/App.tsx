import { useEffect, useMemo, useRef, useState } from "react";
import "./styles/tokens.css";
import en from "./i18n/en.json";
import hi from "./i18n/hi.json";
import mr from "./i18n/mr.json";
import {
  evaluateClaim,
  type ClaimInput,
  type TxnType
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
import { LandingView } from "./components/LandingView.tsx";
import { ClaimWorkspace } from "./components/ClaimWorkspace.tsx";
import { VerificationResults } from "./components/VerificationResults.tsx";
import { ComplaintCenter } from "./components/ComplaintCenter.tsx";
import { EvidenceAndHistory } from "./components/EvidenceAndHistory.tsx";
import { PricingModal } from "./components/PricingModal.tsx";
import { B2BOrganizationBanner } from "./components/B2BOrganizationBanner.tsx";
import {
  activateDemoPlan,
  canAccessFeature,
  canSaveAdditionalDraft,
  getActivePlan,
  getB2BOrgProfile,
  saveB2BOrgProfile,
  type B2BOrgProfile,
  type FeatureKey,
  type PlanTier
} from "./engine/entitlements.ts";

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
  const [activePlan, setActivePlan] = useState<PlanTier>(() => getActivePlan());
  const [pricingOpen, setPricingOpen] = useState<boolean>(false);
  const [highlightFeature, setHighlightFeature] = useState<FeatureKey | null>(null);
  const [orgProfile, setOrgProfile] = useState<B2BOrgProfile>(() => getB2BOrgProfile());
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

  const t = LOCALES[locale];
  const evaluation = useMemo(() => evaluateClaim(claim), [claim]);
  const hasB2BBranding = canAccessFeature(activePlan, "B2B_ORG_BRANDING_AND_EXPORT").allowed;
  const letter = useMemo(
    () =>
      buildComplaintLetter({
        locale,
        level,
        claim,
        evaluation,
        orgBranding: hasB2BBranding ? orgProfile : undefined
      }),
    [locale, level, claim, evaluation, hasB2BBranding, orgProfile]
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
    })();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  function setNotice(msg: string, tone: "info" | "warn" = "info") {
    setStatusMessage(msg);
    setStatusTone(tone);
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
        setNotice("Offline: screenshot queued locally in IndexedDB. Confirm or enter fields below.", "warn");
        setStep("confirm");
        return;
      }

      setExtracting(true);
      setStatusMessage("");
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
        setExtractedFields(detected);

        setClaim((prev) => ({
          ...prev,
          type: (data.type as TxnType | null) ?? prev.type,
          date: data.date ?? prev.date,
          amount: typeof data.amount === "number" ? data.amount : prev.amount,
          bank: data.bank ?? prev.bank,
          txnId: data.txn_id ?? prev.txnId
        }));
        setNotice(
          data.fallbackToManual
            ? "Automatic extraction unavailable for all fields — confirm or enter details manually."
            : "Extracted fields in memory (not stored). Confirm details before calculating.",
          data.fallbackToManual ? "warn" : "info"
        );
      } catch {
        setNotice("Extraction endpoint unreachable — confirm or enter details manually.", "warn");
      } finally {
        setExtracting(false);
        setStep("confirm");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDraft() {
    const id = claim.txnId?.trim() || `claim_${Date.now()}`;
    const isNewDraft = !Object.prototype.hasOwnProperty.call(drafts, id);
    if (isNewDraft) {
      const check = canSaveAdditionalDraft(activePlan, Object.keys(drafts).length);
      if (!check.allowed) {
        setHighlightFeature("UNLIMITED_CASE_TRACKING");
        setPricingOpen(true);
        setNotice(check.reason, "warn");
        return;
      }
    }
    await saveDraftClaim(id, claim);
    const updated = await listDraftClaims<ClaimInput>();
    setDrafts(updated);
    setSavedAtMap((prev) => ({
      ...prev,
      [id]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    }));
    setNotice(`Saved draft "${id}" to Claim History.`);
  }

  function handleSelectPlan(nextPlan: PlanTier) {
    activateDemoPlan(nextPlan);
    setActivePlan(nextPlan);
    setHighlightFeature(null);
    setPricingOpen(false);
    setNotice(`Switched active plan to ${nextPlan}.`);
  }

  function handleToggleB2BMode() {
    const nextPlan: PlanTier = activePlan === "B2B_PARTNER" ? "FREE" : "B2B_PARTNER";
    activateDemoPlan(nextPlan);
    setActivePlan(nextPlan);
    setNotice(
      nextPlan === "B2B_PARTNER"
        ? "Enabled Consumer Help / B2B Partner Desk mode."
        : "Switched back to Free Forever tier."
    );
  }

  function handleChangeEscalationLevel(nextLevel: EscalationLevel) {
    if (nextLevel === "L2_OMBUDSMAN") {
      const entitlement = canAccessFeature(activePlan, "OMBUDSMAN_ESCALATION_PACK");
      if (!entitlement.allowed) {
        setHighlightFeature("OMBUDSMAN_ESCALATION_PACK");
        setPricingOpen(true);
        setNotice(
          "Level 1 initial bank complaint letters are 100% Free Forever. Activate Case Pass (₹99) or Pro to unlock Level 2 Ombudsman escalation packets.",
          "warn"
        );
        return;
      }
    }
    setLevel(nextLevel);
  }

  function handleEditDraft(id: string, draftClaim: ClaimInput) {
    setClaim({ ...draftClaim });
    setStep("confirm");
    setNotice(`Loaded "${id}" for editing.`);
  }

  function handleOpenLetterForDraft(id: string, draftClaim: ClaimInput) {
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

          <button
            type="button"
            className="btn"
            onClick={() => {
              setHighlightFeature(null);
              setPricingOpen(true);
            }}
          >
            {t.planBtnPrefix}: {activePlan}
          </button>

          <button
            type="button"
            className={`btn ${activePlan === "B2B_PARTNER" ? "btn-emerald" : ""}`}
            onClick={handleToggleB2BMode}
          >
            {t.b2bToggleLabel}
          </button>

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

      {hasB2BBranding && (
        <B2BOrganizationBanner
          profile={orgProfile}
          drafts={drafts}
          t={t}
          onChangeProfile={(next) => {
            const saved = saveB2BOrgProfile(next);
            setOrgProfile(saved);
          }}
        />
      )}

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
          onChangeLevel={handleChangeEscalationLevel}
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
        savedAtMap={savedAtMap}
        drafts={drafts}
        onEditDraft={handleEditDraft}
        onOpenLetterForDraft={handleOpenLetterForDraft}
      />

      <PricingModal
        open={pricingOpen}
        activePlan={activePlan}
        highlightFeature={highlightFeature}
        t={t}
        onSelectPlan={handleSelectPlan}
        onClose={() => setPricingOpen(false)}
      />
    </div>
  );
}

export default App;

