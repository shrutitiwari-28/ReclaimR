import type {
  EvidenceItem,
  ReconciliationReport,
  TimelineEvent
} from "../schemas/evidenceTypes.ts";

export interface UserTimelineInput {
  timestampOrDate: string;
  isExactTime?: boolean;
  eventType:
    | "COMPLAINT_RAISED"
    | "BANK_RESPONSE_RECEIVED"
    | "BENEFICIARY_NOT_CREDITED"
    | "REVERSAL_RECEIVED";
  summary: string;
}

export function buildTransactionTimeline(params: {
  items: EvidenceItem[];
  report: ReconciliationReport;
  userEvents?: UserTimelineInput[];
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  let seq = 1;
  const nextId = () => `tl_${seq++}`;

  const txDateRec = params.report.reconciledFacts.transactionDate;
  const txDate = typeof txDateRec?.value === "string" ? txDateRec.value : null;
  const txSourceId = txDateRec?.chosenEvidenceId || "user_input";
  const txSourceType = txDateRec?.chosenEvidenceId ? "EVIDENCE_ITEM" : "USER_ENTERED";

  if (txDate) {
    events.push({
      eventId: nextId(),
      timestampOrDate: txDate,
      isExactTime: txDate.includes("T") || txDate.includes(":"),
      eventType: "PAYMENT_INITIATED",
      summary: "Transaction initiated",
      sourceType: txSourceType,
      sourceRefId: txSourceId
    });

    const debitRec = params.report.reconciledFacts.debitStatus;
    if (debitRec?.value === "DEBITED") {
      events.push({
        eventId: nextId(),
        timestampOrDate: txDate,
        isExactTime: false,
        eventType: "AMOUNT_DEBITED",
        summary: "Amount debited from sender account",
        sourceType: debitRec.chosenEvidenceId ? "EVIDENCE_ITEM" : "USER_ENTERED",
        sourceRefId: debitRec.chosenEvidenceId || "user_input"
      });
    }

    const creditRec = params.report.reconciledFacts.creditStatus;
    if (creditRec?.value === "NOT_CREDITED") {
      events.push({
        eventId: nextId(),
        timestampOrDate: txDate,
        isExactTime: false,
        eventType: "BENEFICIARY_NOT_CREDITED",
        summary: "Beneficiary or merchant reported not credited",
        sourceType: creditRec.chosenEvidenceId ? "EVIDENCE_ITEM" : "USER_ENTERED",
        sourceRefId: creditRec.chosenEvidenceId || "user_input"
      });
    }
  }

  const revStatus = params.report.reconciledFacts.reversalStatus?.value;
  const revDateRec = params.report.reconciledFacts.reversalDate;
  const revDate = typeof revDateRec?.value === "string" ? revDateRec.value : null;
  if (revStatus === "REVERSED" && revDate) {
    events.push({
      eventId: nextId(),
      timestampOrDate: revDate,
      isExactTime: revDate.includes("T") || revDate.includes(":"),
      eventType: "REVERSAL_RECEIVED",
      summary: "Reversal / refund received",
      sourceType: revDateRec?.chosenEvidenceId ? "EVIDENCE_ITEM" : "USER_ENTERED",
      sourceRefId: revDateRec?.chosenEvidenceId || "user_input"
    });
  }

  for (const userEv of params.userEvents ?? []) {
    if (!userEv.timestampOrDate.trim()) continue;
    events.push({
      eventId: nextId(),
      timestampOrDate: userEv.timestampOrDate.trim(),
      isExactTime: Boolean(userEv.isExactTime),
      eventType: userEv.eventType,
      summary: userEv.summary.trim() || userEv.eventType,
      sourceType: "USER_ENTERED",
      sourceRefId: "user_entry"
    });
  }

  for (const item of params.items) {
    events.push({
      eventId: nextId(),
      timestampOrDate: item.uploadedAt,
      isExactTime: true,
      eventType: "EVIDENCE_UPLOADED",
      summary: `Evidence added: ${item.fileName || item.kind}`,
      sourceType: "EVIDENCE_ITEM",
      sourceRefId: item.evidenceId
    });
  }

  return events.sort((a, b) => a.timestampOrDate.localeCompare(b.timestampOrDate));
}
