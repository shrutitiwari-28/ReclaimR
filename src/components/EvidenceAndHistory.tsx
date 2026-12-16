import type { ClaimInput } from "../engine/ruleEngine.ts";
import type {
  EvidenceItem,
  EvidenceSummaryExport,
  ReconciliationReport,
  TimelineEvent
} from "../evidence/schemas/evidenceTypes.ts";
import { IconEdit } from "./Icons";

interface EvidenceAndHistoryProps {
  claim: ClaimInput;
  circular: string;
  extractedFields: Record<string, boolean>;
  evidenceItems: EvidenceItem[];
  reconciliation: ReconciliationReport;
  timeline: TimelineEvent[];
  summaryExport: EvidenceSummaryExport;
  onExportEvidenceJson: () => void;
  onPrintEvidenceSummary: () => void;
  savedAtMap: Record<string, string>;
  drafts: Record<string, ClaimInput>;
  onEditDraft: (id: string, draft: ClaimInput) => void;
  onOpenLetterForDraft: (id: string, draft: ClaimInput) => void;
}

export function EvidenceAndHistory({
  claim,
  circular,
  extractedFields,
  evidenceItems,
  reconciliation,
  timeline,
  summaryExport,
  onExportEvidenceJson,
  onPrintEvidenceSummary,
  savedAtMap,
  drafts,
  onEditDraft,
  onOpenLetterForDraft
}: EvidenceAndHistoryProps) {
  const draftEntries = Object.entries(drafts);

  return (
    <div className="secondary-sections">
      <section className="panel" style={{ padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>
            Evidence Ledger &amp; Reconciliation ({evidenceItems.length} items)
          </h3>
          <div className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="btn" style={{ padding: "5px 9px", fontSize: 12 }} onClick={onExportEvidenceJson}>
              Export JSON Summary
            </button>
            <button type="button" className="btn" style={{ padding: "5px 9px", fontSize: 12 }} onClick={onPrintEvidenceSummary}>
              Print / PDF Summary
            </button>
          </div>
        </div>

        <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--ink-muted)" }}>
          Rule: <strong>{circular}</strong> · Calendar-day basis · Generated summary marker:{" "}
          <code>{String(summaryExport.isGeneratedSummary)}</code>
        </p>

        <div style={{ display: "grid", gap: 8, fontSize: 13 }}>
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

        {evidenceItems.length > 0 && (
          <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 13 }}>Ingested Evidence Items</strong>
            {evidenceItems.map((item) => (
              <div
                key={item.evidenceId}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-surface-alt)",
                  fontSize: 12
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <span>
                    <strong>{item.fileName || item.kind}</strong> ({item.kind}) · ID: <code>{item.evidenceId}</code>
                  </span>
                  <span className="badge-tag">
                    {item.ingestStatus}
                    {item.isDuplicateOfEvidenceId ? ` · Duplicate of ${item.isDuplicateOfEvidenceId}` : ""}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: "var(--ink-subtle)", marginTop: 4 }}>
                  SHA-256: <code>{item.sha256Hash.slice(0, 16)}...</code>
                  {item.ingestMessage ? ` · ${item.ingestMessage}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {reconciliation.matchedGroups.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12 }}>
            <strong>Matched Evidence Groups:</strong>{" "}
            {reconciliation.matchedGroups
              .map((g) => `${g.groupId} (${g.evidenceIds.join(", ")} via ${g.matchedOn.join("+")})`)
              .join("; ")}
          </div>
        )}

        {reconciliation.conflicts.length > 0 && (
          <div
            style={{
              marginTop: 12,
              padding: 10,
              borderRadius: 8,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface-alt)",
              fontSize: 12
            }}
          >
            <strong>Conflicts Requiring Verification ({reconciliation.conflicts.length})</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4 }}>
              {reconciliation.conflicts.map((c) => (
                <li key={c.conflictId}>
                  <strong>{c.fieldPath}</strong>:{" "}
                  {c.valuesByEvidence.map((v) => `${v.sourceLabel} = ${String(v.value)}`).join(" vs. ")} —{" "}
                  {c.verificationPrompt}
                </li>
              ))}
            </ul>
          </div>
        )}

        {timeline.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <strong style={{ fontSize: 13 }}>Chronological Transaction Timeline ({timeline.length})</strong>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4, fontSize: 12 }}>
              {timeline.map((ev) => (
                <li key={ev.eventId}>
                  <strong>{ev.timestampOrDate}</strong> — {ev.summary}{" "}
                  <span style={{ color: "var(--ink-subtle)" }}>
                    [{ev.sourceType}: <code>{ev.sourceRefId}</code>]
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="panel no-print" style={{ padding: 18 }}>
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
                <div style={{ fontSize: 13 }}>
                  <strong>{id}</strong> · {d.type ?? "N/A"} · ₹{(d.amount ?? 0).toLocaleString("en-IN")}
                  <div style={{ fontSize: 11, color: "var(--ink-subtle)" }}>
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
