import type { ClaimInput } from "../engine/ruleEngine.ts";
import { IconEdit } from "./Icons";

export type FieldProvenance = "extracted" | "manual" | "confirmed";

export interface ProvenanceAuditEntry {
  field: string;
  action: "extracted" | "corrected" | "confirmed";
  at: string;
}

function provenanceLabel(state?: FieldProvenance): string {
  if (state === "extracted") return "Extracted";
  if (state === "confirmed") return "User-Confirmed";
  return "Manually Entered";
}

interface EvidenceAndHistoryProps {
  claim: ClaimInput;
  circular: string;
  ruleStatusLabel: string;
  fieldProvenance: Record<string, FieldProvenance>;
  provenanceHistory: ProvenanceAuditEntry[];
  savedAtMap: Record<string, string>;
  drafts: Record<string, ClaimInput>;
  onEditDraft: (id: string, draft: ClaimInput) => void;
  onOpenLetterForDraft: (id: string, draft: ClaimInput) => void;
}

export function EvidenceAndHistory({
  claim,
  circular,
  ruleStatusLabel,
  fieldProvenance,
  provenanceHistory,
  savedAtMap,
  drafts,
  onEditDraft,
  onOpenLetterForDraft
}: EvidenceAndHistoryProps) {
  const draftEntries = Object.entries(drafts);

  const ledgerRows: Array<{ key: string; label: string; value: string }> = [
    {
      key: "bank",
      label: "Bank / PSP",
      value: claim.bank || "Unset"
    },
    {
      key: "type",
      label: "Channel",
      value: claim.type || "N/A"
    },
    {
      key: "date",
      label: "Date (T)",
      value: claim.date || "Unset"
    },
    {
      key: "amount",
      label: "Amount",
      value:
        typeof claim.amount === "number"
          ? `₹${claim.amount.toLocaleString("en-IN")}`
          : "Unset"
    },
    {
      key: "txnId",
      label: "Txn ID / UTR",
      value: claim.txnId?.trim() || "Unset"
    },
    {
      key: "reversed",
      label: "Reversal",
      value: claim.reversed
    }
  ];

  return (
    <div className="secondary-sections no-print">
      <section className="panel" style={{ padding: 18 }}>
        <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Evidence Ledger</h3>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--ink-muted)" }}>
          Rule: <strong className="mono-code">{circular}</strong> · {ruleStatusLabel}
        </p>
        <div className="tabular-num" style={{ display: "grid", gap: 8, fontSize: 13 }}>
          {ledgerRows.map((row) => {
            const state = fieldProvenance[row.key] ?? "manual";
            return (
              <div
                key={row.key}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap"
                }}
              >
                <span>
                  {row.label} ({row.value})
                </span>
                <span
                  className={`badge-tag ${
                    state === "confirmed" ? "badge-confirmed" : ""
                  }`}
                >
                  {provenanceLabel(state)}
                </span>
              </div>
            );
          })}
        </div>

        {provenanceHistory.length > 0 && (
          <div
            style={{
              marginTop: 14,
              paddingTop: 10,
              borderTop: "1px solid var(--border-subtle)",
              fontSize: 12,
              color: "var(--ink-muted)"
            }}
          >
            <strong style={{ color: "var(--ink-charcoal)", display: "block", marginBottom: 6 }}>
              Evidence Audit Trail ({provenanceHistory.length})
            </strong>
            <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 3 }}>
              {provenanceHistory.slice(-6).map((entry, idx) => (
                <li key={`${entry.field}-${entry.action}-${entry.at}-${idx}`}>
                  <span className="mono-code">{entry.field}</span> · {entry.action} ({entry.at})
                </li>
              ))}
            </ul>
          </div>
        )}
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
                  <strong className="mono-code">{id}</strong> · {d.type ?? "N/A"} ·{" "}
                  {typeof d.amount === "number"
                    ? `₹${d.amount.toLocaleString("en-IN")}`
                    : "Amount unset"}
                  <div style={{ fontSize: 12, color: "var(--ink-subtle)" }}>
                    Txn: {d.date || "N/A"} · Reversed: {d.reversed}
                    {savedAtMap[id] ? ` · Saved ${savedAtMap[id]}` : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                    aria-label={`Edit saved draft ${id}`}
                    onClick={() => onEditDraft(id, d)}
                  >
                    <IconEdit size={13} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                    aria-label={`Open complaint letter for draft ${id}`}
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
