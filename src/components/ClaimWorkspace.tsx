import { useState } from "react";
import type { ClaimInput, ReversalAnswer, TxnType } from "../engine/ruleEngine.ts";
import type {
  EvidenceCompletenessChecklist,
  EvidenceItem,
  ExtractedTransactionFields,
  FieldProvenanceRecord
} from "../evidence/schemas/evidenceTypes.ts";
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
  onAddPastedText: (text: string, label?: string) => void;
  evidenceItems: EvidenceItem[];
  extractionsByEvidenceId: Record<string, ExtractedTransactionFields>;
  provenanceRecords: FieldProvenanceRecord[];
  checklist: EvidenceCompletenessChecklist;
  onConfirmField: (evidenceId: string, fieldPath: string) => void;
  onCorrectField: (evidenceId: string, fieldPath: string, nextValue: unknown, note?: string) => void;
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
  onAddPastedText,
  evidenceItems,
  extractionsByEvidenceId,
  provenanceRecords,
  checklist,
  onConfirmField,
  onCorrectField,
  onSkipToConfirm,
  onChangeClaim,
  onSaveDraft,
  onEvaluate
}: ClaimWorkspaceProps) {
  const [pastedText, setPastedText] = useState("");
  const [pastedLabel, setPastedLabel] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraftValue, setEditDraftValue] = useState<string>("");
  const [editNote, setEditNote] = useState<string>("");

  function handlePasteSubmit() {
    if (!pastedText.trim()) return;
    onAddPastedText(pastedText, pastedLabel.trim() || undefined);
    setPastedText("");
    setPastedLabel("");
  }

  function startEdit(rec: FieldProvenanceRecord) {
    const key = `${rec.evidenceId}:${rec.fieldPath}`;
    setEditingKey(key);
    setEditDraftValue(rec.normalisedValue === null || rec.normalisedValue === undefined ? "" : String(rec.normalisedValue));
    setEditNote("");
  }

  function commitEdit(rec: FieldProvenanceRecord) {
    let parsed: unknown = editDraftValue;
    if (rec.fieldPath === "amountInr") {
      const n = Number(editDraftValue.replace(/[₹,\s]|INR|Rs\.?/gi, ""));
      parsed = Number.isFinite(n) && n > 0 ? n : null;
    } else if (editDraftValue.trim() === "") {
      parsed = null;
    }
    onCorrectField(rec.evidenceId, rec.fieldPath, parsed, editNote.trim() || undefined);
    setEditingKey(null);
    setEditDraftValue("");
    setEditNote("");
  }

  if (mode === "upload") {
    return (
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Payment Evidence Intake</h2>
          <span className="badge-tag">Local Evidence &amp; Reconciliation</span>
        </div>
        <p style={{ color: "var(--ink-muted)", fontSize: 14, marginTop: 6 }}>
          Upload one or more screenshots, PDFs, or text receipts, or paste bank SMS/email alerts.
          Scanned/encrypted PDFs or missing OCR fall back cleanly to manual entry without fabricating facts.
        </p>

        <div className="upload-dropzone">
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <IconUpload size={18} />
            <strong>Upload Multiple Evidence Files (PNG / JPG / WEBP / PDF / TXT)</strong>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,.txt,.pdf,.png,.jpg,.jpeg,.webp"
            onChange={onFileChange}
          />
          {extracting && (
            <p style={{ margin: "10px 0 0", fontSize: 13, fontWeight: 600 }}>
              Processing evidence and extracting candidate fields...
            </p>
          )}
          {previewUrl && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                Latest Image Preview:
              </div>
              <img
                src={previewUrl}
                alt="Uploaded payment screenshot preview"
                style={{
                  maxHeight: 200,
                  maxWidth: "100%",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)"
                }}
              />
            </div>
          )}
        </div>

        <div
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 10,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface-alt)",
            display: "grid",
            gap: 10
          }}
        >
          <strong style={{ fontSize: 14 }}>Or Paste Bank SMS / Email Alert</strong>
          <input
            type="text"
            className="field-input"
            placeholder="Optional source label (e.g., HDFC Debit SMS or Statement Email)"
            value={pastedLabel}
            onChange={(e) => setPastedLabel(e.target.value)}
          />
          <textarea
            rows={3}
            className="field-input"
            placeholder="Paste SMS or email text with amount, date, or UTR/RRN..."
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn" onClick={handlePasteSubmit}>
              Ingest Pasted Text
            </button>
            <button type="button" className="btn btn-primary" onClick={onSkipToConfirm}>
              Continue to Fact Confirmation
              <IconArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>
    );
  }

  const keyFields = provenanceRecords.filter((r) =>
    [
      "amountInr",
      "transactionDate",
      "utrOrRrn",
      "paymentMethod",
      "debitStatus",
      "creditStatus",
      "reversalStatus",
      "reversalDate"
    ].includes(r.fieldPath)
  );

  return (
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Confirm Transaction &amp; Reversal Facts</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
            Compare raw vs. normalised values, confirm or correct extracted fields, and check completeness before evaluating TAT.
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

      {keyFields.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>
            Extracted Fields — Raw vs. Normalised &amp; Provenance
          </h3>
          <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--ink-muted)" }}>
            Confidence scores indicate extraction certainty only, never document authenticity.
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            {keyFields.map((rec) => {
              const rowKey = `${rec.evidenceId}:${rec.fieldPath}`;
              const isEditing = editingKey === rowKey;
              const rawDisplay =
                rec.rawValue === null || rec.rawValue === undefined || rec.rawValue === ""
                  ? "—"
                  : String(rec.rawValue);
              const normDisplay =
                rec.normalisedValue === null || rec.normalisedValue === undefined || rec.normalisedValue === ""
                  ? "UNKNOWN"
                  : String(rec.normalisedValue);

              return (
                <div
                  key={rowKey}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface-alt)",
                    fontSize: 12,
                    display: "grid",
                    gap: 6
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                    <div>
                      <strong>{rec.fieldPath}</strong> · Source: <span>{rec.sourceLabel}</span> ({rec.extractionMethod})
                    </div>
                    <span className="badge-tag">
                      {rec.verificationStatus}
                      {typeof rec.confidence === "number" ? ` · ${Math.round(rec.confidence * 100)}%` : ""}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", color: "var(--ink-muted)" }}>
                    <span>Raw: <strong>{rawDisplay}</strong></span>
                    <span>Normalised: <strong>{normDisplay}</strong></span>
                    <span>Edits: <strong>{rec.correctionHistory.length}</strong></span>
                  </div>

                  {isEditing ? (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <input
                        type="text"
                        className="field-input"
                        style={{ maxWidth: 220 }}
                        value={editDraftValue}
                        onChange={(e) => setEditDraftValue(e.target.value)}
                        placeholder="Corrected normalised value"
                      />
                      <input
                        type="text"
                        className="field-input"
                        style={{ maxWidth: 220 }}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Reason / note (optional)"
                      />
                      <button type="button" className="btn btn-primary" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => commitEdit(rec)}>
                        Save Correction
                      </button>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setEditingKey(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => onConfirmField(rec.evidenceId, rec.fieldPath)}>
                        Confirm
                      </button>
                      <button type="button" className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => startEdit(rec)}>
                        Edit / Correct
                      </button>
                    </div>
                  )}

                  {rec.correctionHistory.length > 0 && (
                    <div style={{ fontSize: 11, color: "var(--ink-subtle)" }}>
                      History: {rec.correctionHistory.map((h, idx) => (
                        <span key={idx}>
                          [{h.changedAt.slice(0, 19)}: {String(h.previousValue ?? "null")} -&gt; {String(h.nextValue ?? "null")}
                          {h.note ? ` (${h.note})` : ""}]{" "}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        style={{
          marginTop: 18,
          padding: 12,
          borderRadius: 9,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-surface-alt)",
          fontSize: 12
        }}
      >
        <strong>Evidence Completeness ({checklist.channelOrSubtype})</strong> ·{" "}
        <span>{checklist.isBlocked ? "Required items missing" : "Ready to proceed (optional items do not block)"}</span>
        <ul style={{ margin: "8px 0 0", paddingLeft: 18, display: "grid", gap: 4 }}>
          {checklist.items.map((item) => (
            <li key={item.fieldKey}>
              <strong>{item.label}</strong> [{item.requirement}] — {item.satisfied ? "Present" : "Missing"}: {item.reason}
            </li>
          ))}
        </ul>
        {evidenceItems.length > 0 && (
          <div style={{ marginTop: 6, color: "var(--ink-subtle)" }}>
            Attached items: {evidenceItems.length} · Extracted records: {Object.keys(extractionsByEvidenceId).length}
          </div>
        )}
      </div>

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
