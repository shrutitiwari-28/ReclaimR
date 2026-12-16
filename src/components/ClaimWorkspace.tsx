import type { ClaimInput, ReversalAnswer, TxnType } from "../engine/ruleEngine.ts";
import { IconArrowRight, IconUpload } from "./Icons";

interface ClaimWorkspaceProps {
  mode: "upload" | "confirm";
  claim: ClaimInput;
  t: Record<string, string>;
  previewUrl: string | null;
  extracting: boolean;
  confidenceMap: Record<string, number>;
  extractedFields: Record<string, boolean>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSkipToConfirm: () => void;
  onChangeClaim: (updated: ClaimInput) => void;
  onSaveDraft: () => void;
  onEvaluate: () => void;
}

export function ClaimWorkspace({
  mode,
  claim,
  t,
  previewUrl,
  extracting,
  confidenceMap,
  extractedFields,
  fileInputRef,
  onFileChange,
  onSkipToConfirm,
  onChangeClaim,
  onSaveDraft,
  onEvaluate
}: ClaimWorkspaceProps) {
  if (mode === "upload") {
    return (
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Payment Evidence Intake</h2>
          <span className="badge-tag">In-Memory Only · Zero Server Storage</span>
        </div>
        <p style={{ color: "var(--ink-muted)", fontSize: 14, marginTop: 6 }}>
          Select a failed UPI, IMPS, merchant, ATM, or card screenshot to extract candidate fields,
          or proceed straight to manual entry.
        </p>

        <div className="upload-dropzone">
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <IconUpload size={18} />
            <strong>Upload Transaction Screenshot (PNG / JPG / WEBP)</strong>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={onFileChange}
          />
          {extracting && (
            <p style={{ margin: "10px 0 0", fontSize: 13, fontWeight: 600 }}>
              Analyzing screenshot in memory...
            </p>
          )}
          {previewUrl && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                Local Preview (not uploaded to persistent storage):
              </div>
              <img
                src={previewUrl}
                alt="Uploaded payment screenshot preview"
                style={{
                  maxHeight: 220,
                  maxWidth: "100%",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)"
                }}
              />
            </div>
          )}
        </div>

        <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-primary" onClick={onSkipToConfirm}>
            Continue to Fact Confirmation
            <IconArrowRight size={15} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Confirm Transaction &amp; Reversal Facts</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
            Review every field before evaluating statutory TAT eligibility.
          </p>
        </div>
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Attached receipt thumbnail"
            style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border-subtle)" }}
          />
        )}
      </div>

      <div className="form-grid">
        <label className="field-label">
          <span>
            Bank / PSP Name{" "}
            <span className={`badge-tag ${extractedFields.bank ? "" : "badge-confirmed"}`}>
              {extractedFields.bank ? "Extracted" : "Confirmed"}
            </span>
          </span>
          <input
            type="text"
            className="field-input"
            value={claim.bank ?? ""}
            onChange={(e) => onChangeClaim({ ...claim, bank: e.target.value })}
          />
        </label>

        <label className="field-label">
          <span>
            Payment Channel{" "}
            <span className={`badge-tag ${extractedFields.type ? "" : "badge-confirmed"}`}>
              {extractedFields.type ? "Extracted" : "Confirmed"}
              {confidenceMap.type !== undefined ? ` · ${Math.round(confidenceMap.type * 100)}%` : ""}
            </span>
          </span>
          <select
            className="field-select"
            value={claim.type ?? "UPI_P2P"}
            onChange={(e) => onChangeClaim({ ...claim, type: e.target.value as TxnType })}
          >
            <option value="UPI_P2P">UPI_P2P (T+1 calendar day)</option>
            <option value="IMPS">IMPS (T+1 calendar day)</option>
            <option value="UPI_MERCHANT">UPI_MERCHANT (T+5 calendar days)</option>
            <option value="ATM">ATM (T+5 calendar days)</option>
            <option value="CARD">CARD (T+5 calendar days)</option>
          </select>
        </label>

        <label className="field-label">
          <span>
            Transaction Date (T){" "}
            <span className={`badge-tag ${extractedFields.date ? "" : "badge-confirmed"}`}>
              {extractedFields.date ? "Extracted" : "Confirmed"}
              {confidenceMap.date !== undefined ? ` · ${Math.round(confidenceMap.date * 100)}%` : ""}
            </span>
          </span>
          <input
            type="date"
            className="field-input"
            value={claim.date ?? ""}
            onChange={(e) => onChangeClaim({ ...claim, date: e.target.value })}
          />
        </label>

        <label className="field-label">
          <span>
            Transaction Amount (INR){" "}
            <span className={`badge-tag ${extractedFields.amount ? "" : "badge-confirmed"}`}>
              {extractedFields.amount ? "Extracted" : "Confirmed"}
            </span>
          </span>
          <input
            type="number"
            min={0}
            className="field-input"
            value={claim.amount ?? ""}
            onChange={(e) => onChangeClaim({ ...claim, amount: Number(e.target.value) })}
          />
        </label>

        <label className="field-label" style={{ gridColumn: "1 / -1" }}>
          <span>
            Transaction ID / UTR{" "}
            <span className={`badge-tag ${extractedFields.txnId ? "" : "badge-confirmed"}`}>
              {extractedFields.txnId ? "Extracted" : "Confirmed"}
            </span>
          </span>
          <input
            type="text"
            className="field-input"
            placeholder="Enter bank reference or UPI UTR"
            value={claim.txnId ?? ""}
            onChange={(e) => onChangeClaim({ ...claim, txnId: e.target.value })}
          />
        </label>
      </div>

      <div style={{ display: "grid", gap: 10, marginTop: 16, fontSize: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={Boolean(claim.senderDebited)}
            onChange={(e) => onChangeClaim({ ...claim, senderDebited: e.target.checked })}
          />
          Sender account was debited
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={Boolean(claim.beneficiaryCredited)}
            onChange={(e) => onChangeClaim({ ...claim, beneficiaryCredited: e.target.checked })}
          />
          Beneficiary or merchant account was already credited
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={Boolean(claim.unauthorizedFraud)}
            onChange={(e) => onChangeClaim({ ...claim, unauthorizedFraud: e.target.checked })}
          />
          Unauthorized or fraud dispute (outside TAT circular scope)
        </label>
      </div>

      <fieldset
        style={{
          marginTop: 16,
          padding: 14,
          borderRadius: 10,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-surface-alt)"
        }}
      >
        <legend style={{ fontWeight: 700, fontSize: 13, padding: "0 6px" }}>{t.askReversal}</legend>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 14 }}>
          {(["yes", "no", "unsure"] as ReversalAnswer[]).map((ans) => (
            <label key={ans} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="radio"
                name="reversed"
                checked={claim.reversed === ans}
                onChange={() => onChangeClaim({ ...claim, reversed: ans })}
              />
              {ans === "yes" ? t.reversedYes : ans === "no" ? t.reversedNo : t.reversedUnsure}
            </label>
          ))}
        </div>

        {claim.reversed === "yes" && (
          <div style={{ marginTop: 12 }}>
            <label className="field-label" style={{ maxWidth: 260 }}>
              <span>Reversal Date (R)</span>
              <input
                type="date"
                className="field-input"
                value={claim.reversalDate ?? ""}
                onChange={(e) => onChangeClaim({ ...claim, reversalDate: e.target.value })}
              />
            </label>
          </div>
        )}
      </fieldset>

      <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={onSaveDraft}>
          Save Draft to Ledger
        </button>
        <button type="button" className="btn btn-emerald" onClick={onEvaluate}>
          Evaluate TAT Claim
          <IconArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}
