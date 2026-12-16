import type { ClaimInput } from "../engine/ruleEngine.ts";
import { IconEdit } from "./Icons";

interface EvidenceAndHistoryProps {
  claim: ClaimInput;
  circular: string;
  extractedFields: Record<string, boolean>;
  savedAtMap: Record<string, string>;
  drafts: Record<string, ClaimInput>;
  onEditDraft: (id: string, draft: ClaimInput) => void;
  onOpenLetterForDraft: (id: string, draft: ClaimInput) => void;
}

export function EvidenceAndHistory({
  claim,
  circular,
  extractedFields,
  savedAtMap,
  drafts,
  onEditDraft,
  onOpenLetterForDraft
}: EvidenceAndHistoryProps) {
  const draftEntries = Object.entries(drafts);

  return (
    <div className="secondary-sections no-print">
      <section className="panel" style={{ padding: 18 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Evidence Ledger</h3>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--ink-muted)" }}>
          Rule: <strong className="mono-code">{circular}</strong> · Calendar-day basis
        </p>
        <div className="tabular-num" style={{ display: "grid", gap: 8, fontSize: 13 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Channel &amp; Date ({claim.type || "N/A"} · {claim.date || "unset"})</span>
            <span className={`badge-tag ${extractedFields.date ? "" : "badge-confirmed"}`}>
              {extractedFields.date ? "Extracted" : "User-Confirmed"}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Amount (₹{(claim.amount ?? 0).toLocaleString("en-IN")})</span>
            <span className={`badge-tag ${extractedFields.amount ? "" : "badge-confirmed"}`}>
              {extractedFields.amount ? "Extracted" : "User-Confirmed"}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Reversal ({claim.reversed})</span>
            <span className="badge-tag badge-confirmed">User-Confirmed</span>
          </div>
        </div>
      </section>

      <section className="panel" style={{ padding: 18 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
          Claim History ({draftEntries.length})
        </h3>
        {draftEntries.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--ink-muted)" }}>
            No saved claims in IndexedDB yet. Save a draft to track status and reopen letters.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {draftEntries.map(([id, d]) => (
              <div
                key={id}
                style={{
                  padding: "10px 12px",
                  borderRadius: 9,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-surface-alt)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap"
                }}
              >
                <div className="tabular-num" style={{ fontSize: 13 }}>
                  <strong className="mono-code">{id}</strong> · {d.type ?? "N/A"} · ₹{(d.amount ?? 0).toLocaleString("en-IN")}
                  <div style={{ fontSize: 12, color: "var(--ink-subtle)" }}>
                    Txn: {d.date || "N/A"} · Reversed: {d.reversed}
                    {savedAtMap[id] ? ` · Saved ${savedAtMap[id]}` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => onEditDraft(id, d)}
                  >
                    <IconEdit size={13} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => onOpenLetterForDraft(id, d)}
                  >
                    Letter
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
