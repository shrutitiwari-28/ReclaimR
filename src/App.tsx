import { useEffect, useMemo, useRef, useState } from "react";
import en from "./i18n/en.json";
import hi from "./i18n/hi.json";
import mr from "./i18n/mr.json";
import {
  evaluateClaim,
  type ClaimInput,
  type ReversalAnswer,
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

const LOCALES: Record<LocaleCode, Record<string, string>> = { en, hi, mr };

const SPEECH_LANG: Record<LocaleCode, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN"
};

export function App() {
  const [locale, setLocale] = useState<LocaleCode>("en");
  const [step, setStep] = useState<"upload" | "confirm" | "result" | "letter">("upload");
  const [level, setLevel] = useState<EscalationLevel>("L1_NODAL");
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [drafts, setDrafts] = useState<Record<string, ClaimInput>>({});
  const [extracting, setExtracting] = useState<boolean>(false);
  const [confidenceMap, setConfidenceMap] = useState<Record<string, number>>({});
  const [statusMessage, setStatusMessage] = useState<string>("");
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

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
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
        setStatusMessage("Offline: queued screenshot in IndexedDB or enter fields manually.");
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
        setClaim((prev) => ({
          ...prev,
          type: (data.type as TxnType | null) ?? prev.type,
          date: data.date ?? prev.date,
          amount: typeof data.amount === "number" ? data.amount : prev.amount,
          bank: data.bank ?? prev.bank,
          txnId: data.txn_id ?? prev.txnId
        }));
        setStatusMessage(
          data.fallbackToManual
            ? "Could not auto-extract all fields — please confirm or enter manually."
            : "Extracted fields in memory (not stored). Confirm details below."
        );
      } catch {
        setStatusMessage("Extraction unavailable — confirm or enter details manually.");
      } finally {
        setExtracting(false);
        setStep("confirm");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDraft() {
    const id = claim.txnId?.trim() || `claim_${Date.now()}`;
    await saveDraftClaim(id, claim);
    const updated = await listDraftClaims<ClaimInput>();
    setDrafts(updated);
    setStatusMessage(`Saved draft "${id}" to local IndexedDB ledger.`);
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

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `${letter.subject}\n\n${letter.body}`
  )}`;
  const mailtoUrl = `mailto:?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(
    letter.body
  )}`;

  return (
    <main style={{ maxWidth: 820, margin: "0 auto", padding: 20, fontFamily: "system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0 }}>{t.appTitle}</h1>
          <p style={{ margin: "4px 0 0", opacity: 0.8 }}>{t.tagline}</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span>{isOnline ? "Online" : "Offline"} · Queue: {queuedCount}</span>
          {(["en", "hi", "mr"] as LocaleCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLocale(code)}
              style={{ fontWeight: locale === code ? 700 : 400 }}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <p style={{ fontSize: 12, background: "#f4f6f8", padding: 10, borderRadius: 6 }}>
        {t.disclaimer}
      </p>

      <nav style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <button type="button" onClick={() => setStep("upload")}>1. Upload</button>
        <button type="button" onClick={() => setStep("confirm")}>2. Confirm</button>
        <button type="button" onClick={() => setStep("result")}>3. Result</button>
        <button type="button" onClick={() => setStep("letter")}>4. Letter</button>
      </nav>

      {statusMessage && (
        <p role="status" style={{ padding: 10, background: "#eef6ff", borderRadius: 6 }}>
          {statusMessage}
        </p>
      )}

      {step === "upload" && (
        <section>
          <h2>Failed Payment Evidence (UPI / IMPS / Merchant / ATM / Card)</h2>
          <p>Screenshots are processed in memory only and never logged or stored server-side.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
          />
          {extracting && <p>Extracting fields...</p>}
          <div style={{ marginTop: 12 }}>
            <button type="button" onClick={() => setStep("confirm")}>
              Skip Screenshot &amp; Enter Manually
            </button>
          </div>
        </section>
      )}

      {step === "confirm" && (
        <section style={{ display: "grid", gap: 10 }}>
          <h2>Confirm Transaction &amp; Reversal Facts</h2>
          <label>
            Channel:
            <select
              value={claim.type ?? "UPI_P2P"}
              onChange={(e) => setClaim({ ...claim, type: e.target.value as TxnType })}
            >
              <option value="UPI_P2P">UPI_P2P (T+1)</option>
              <option value="IMPS">IMPS (T+1)</option>
              <option value="UPI_MERCHANT">UPI_MERCHANT (T+5)</option>
              <option value="ATM">ATM (T+5)</option>
              <option value="CARD">CARD (T+5)</option>
            </select>
            {confidenceMap.type !== undefined && <span> (conf: {confidenceMap.type})</span>}
          </label>

          <label>
            Transaction Date (T):
            <input
              type="date"
              value={claim.date ?? ""}
              onChange={(e) => setClaim({ ...claim, date: e.target.value })}
            />
            {confidenceMap.date !== undefined && <span> (conf: {confidenceMap.date})</span>}
          </label>

          <label>
            Amount (INR):
            <input
              type="number"
              value={claim.amount ?? ""}
              onChange={(e) => setClaim({ ...claim, amount: Number(e.target.value) })}
            />
          </label>

          <label>
            Txn ID / UTR:
            <input
              type="text"
              value={claim.txnId ?? ""}
              onChange={(e) => setClaim({ ...claim, txnId: e.target.value })}
            />
          </label>

          <label>
            <input
              type="checkbox"
              checked={Boolean(claim.senderDebited)}
              onChange={(e) => setClaim({ ...claim, senderDebited: e.target.checked })}
            />
            Sender account debited
          </label>

          <label>
            <input
              type="checkbox"
              checked={Boolean(claim.beneficiaryCredited)}
              onChange={(e) => setClaim({ ...claim, beneficiaryCredited: e.target.checked })}
            />
            Beneficiary / merchant already credited
          </label>

          <label>
            <input
              type="checkbox"
              checked={Boolean(claim.unauthorizedFraud)}
              onChange={(e) => setClaim({ ...claim, unauthorizedFraud: e.target.checked })}
            />
            Unauthorized / fraud transaction (outside TAT circular)
          </label>

          <fieldset>
            <legend>{t.askReversal}</legend>
            {(["yes", "no", "unsure"] as ReversalAnswer[]).map((ans) => (
              <label key={ans} style={{ marginRight: 12 }}>
                <input
                  type="radio"
                  name="reversed"
                  checked={claim.reversed === ans}
                  onChange={() => setClaim({ ...claim, reversed: ans })}
                />
                {ans === "yes" ? t.reversedYes : ans === "no" ? t.reversedNo : t.reversedUnsure}
              </label>
            ))}
            {claim.reversed === "yes" && (
              <div style={{ marginTop: 8 }}>
                <label>
                  Reversal Date (R):
                  <input
                    type="date"
                    value={claim.reversalDate ?? ""}
                    onChange={(e) => setClaim({ ...claim, reversalDate: e.target.value })}
                  />
                </label>
              </div>
            )}
          </fieldset>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={handleSaveDraft}>Save Draft to Ledger</button>
            <button type="button" onClick={() => setStep("result")}>Evaluate TAT Claim</button>
          </div>
        </section>
      )}

      {step === "result" && (
        <section>
          <h2>TAT Evaluation Result</h2>
          <p><strong>Status:</strong> {evaluation.status}</p>
          <p><strong>Circular:</strong> {evaluation.circular}</p>
          <p><strong>TAT Deadline:</strong> {evaluation.deadline ?? "N/A"}</p>
          <p><strong>Days Late:</strong> {evaluation.lateDays}</p>
          <p><strong>Statutory Compensation (₹100/day):</strong> ₹{evaluation.compensationInr}</p>
          {evaluation.missingFields.length > 0 && (
            <p><strong>Missing / Unconfirmed Fields:</strong> {evaluation.missingFields.join(", ")}</p>
          )}
          <ul>
            {evaluation.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={speakSummary}>Read Aloud ({SPEECH_LANG[locale]})</button>
            <button type="button" onClick={() => setStep("letter")}>Generate Complaint Letter</button>
          </div>
        </section>
      )}

      {step === "letter" && (
        <section>
          <h2>Complaint Packet</h2>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button type="button" onClick={() => setLevel("L1_NODAL")}>
              Level 1: Bank Nodal Officer
            </button>
            <button type="button" onClick={() => setLevel("L2_OMBUDSMAN")}>
              Level 2: RBI Ombudsman (cms.rbi.org.in)
            </button>
          </div>
          <p><strong>Subject:</strong> {letter.subject}</p>
          <pre style={{ whiteSpace: "pre-wrap", background: "#f8fafc", padding: 12, borderRadius: 6 }}>
            {letter.body}
          </pre>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => window.print()}>Print / Save as PDF</button>
            <a href={whatsappUrl} target="_blank" rel="noreferrer">Share via WhatsApp</a>
            <a href={mailtoUrl}>Open Email Client</a>
          </div>
        </section>
      )}

      <hr style={{ margin: "24px 0" }} />

      <section>
        <h3>Claim Evidence Ledger ({Object.keys(drafts).length} saved drafts)</h3>
        {Object.keys(drafts).length === 0 ? (
          <p>No saved drafts yet.</p>
        ) : (
          <ul>
            {Object.entries(drafts).map(([id, d]) => (
              <li key={id}>
                <strong>{id}</strong> — {d.type} · ₹{d.amount ?? 0} · {d.date ?? "no date"} · reversed: {d.reversed}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export default App;
