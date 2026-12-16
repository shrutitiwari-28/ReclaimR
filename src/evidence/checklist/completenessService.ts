import type {
  ChecklistItem,
  EvidenceCompletenessChecklist,
  ReconciliationReport
} from "../schemas/evidenceTypes.ts";

function hasFact(report: ReconciliationReport, key: string): boolean {
  const entry = report.reconciledFacts[key];
  if (!entry) return false;
  return entry.value !== null && entry.value !== undefined && entry.value !== "UNKNOWN";
}

export function buildContextualChecklist(
  paymentMethod: string | null | undefined,
  report: ReconciliationReport
): EvidenceCompletenessChecklist {
  const method = (paymentMethod || "UNKNOWN").toUpperCase();
  const isUpiOrImps = method === "UPI" || method === "IMPS";
  const isReversed = report.reconciledFacts.reversalStatus?.value === "REVERSED";

  const items: ChecklistItem[] = [
    {
      fieldKey: "amountInr",
      label: "Transaction amount (INR)",
      requirement: "REQUIRED",
      satisfied: hasFact(report, "amountInr"),
      reason: "Needed to identify the transaction and assess potential regulatory exposure."
    },
    {
      fieldKey: "transactionDate",
      label: "Transaction date",
      requirement: "REQUIRED",
      satisfied: hasFact(report, "transactionDate"),
      reason: "Needed to calculate turnaround time (TAT) windows and deadlines."
    },
    {
      fieldKey: "debitStatus",
      label: "Account debit status",
      requirement: "REQUIRED",
      satisfied: hasFact(report, "debitStatus"),
      reason: "Needed to confirm whether money left your account."
    },
    {
      fieldKey: "utrOrRrn",
      label: "UTR / RRN / Reference number",
      requirement: isUpiOrImps ? "RECOMMENDED" : "OPTIONAL",
      satisfied: hasFact(report, "utrOrRrn") || hasFact(report, "upiRef"),
      reason: isUpiOrImps
        ? "Strongly helps match bank/PSP records for UPI/IMPS disputes, though optional to proceed."
        : "Helpful reference when available for this payment channel."
    },
    {
      fieldKey: "reversalDate",
      label: "Reversal / refund date",
      requirement: isReversed ? "REQUIRED" : "NOT_APPLICABLE",
      satisfied: isReversed ? hasFact(report, "reversalDate") : true,
      reason: isReversed
        ? "Needed when a reversal occurred to check whether it arrived on time or late."
        : "Not applicable unless a reversal has already occurred."
    },
    {
      fieldKey: "merchantOrBeneficiary",
      label: "Merchant or beneficiary name",
      requirement: "OPTIONAL",
      satisfied: hasFact(report, "merchantOrBeneficiary"),
      reason: "Optional context; missing merchant/beneficiary details do not block review."
    }
  ];

  const requiredMissing = items.some(
    (item) => item.requirement === "REQUIRED" && !item.satisfied
  );

  return {
    channelOrSubtype: method,
    isBlocked: requiredMissing,
    items
  };
}
