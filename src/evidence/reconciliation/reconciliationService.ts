import type {
  EvidenceConflict,
  EvidenceItem,
  FieldProvenanceRecord,
  MatchedEvidenceGroup,
  ReconciliationReport,
  ReconciledFieldValue,
  UnresolvedFact
} from "../schemas/evidenceTypes.ts";

function pickRefKey(records: FieldProvenanceRecord[], evidenceId: string): string | null {
  const byId = records.filter((r) => r.evidenceId === evidenceId);
  const getVal = (path: string): string | null => {
    const found = byId.find((r) => r.fieldPath === path);
    if (!found || found.normalisedValue === null || found.normalisedValue === undefined) {
      return null;
    }
    const v = String(found.normalisedValue).trim();
    return v.length > 0 ? v : null;
  };

  return (
    getVal("utrOrRrn") ||
    getVal("upiRef") ||
    getVal("transactionId") ||
    null
  );
}

export function reconcileEvidence(
  items: EvidenceItem[],
  provenanceRecords: FieldProvenanceRecord[]
): ReconciliationReport {
  const duplicateEvidenceIds = items
    .filter((i) => Boolean(i.isDuplicateOfEvidenceId))
    .map((i) => i.evidenceId);

  const activeItems = items.filter((i) => !i.isDuplicateOfEvidenceId);
  const matchedGroups: MatchedEvidenceGroup[] = [];

  if (activeItems.length > 1) {
    const refBuckets = new Map<string, string[]>();
    const fallbackBuckets = new Map<string, string[]>();

    for (const item of activeItems) {
      const ref = pickRefKey(provenanceRecords, item.evidenceId);
      if (ref) {
        const list = refBuckets.get(ref) ?? [];
        list.push(item.evidenceId);
        refBuckets.set(ref, list);
      } else {
        const itemRecs = provenanceRecords.filter((r) => r.evidenceId === item.evidenceId);
        const amt = itemRecs.find((r) => r.fieldPath === "amountInr")?.normalisedValue ?? "";
        const dt = itemRecs.find((r) => r.fieldPath === "transactionDate")?.normalisedValue ?? "";
        const key = `${dt}|${amt}`;
        if (dt && amt) {
          const list = fallbackBuckets.get(key) ?? [];
          list.push(item.evidenceId);
          fallbackBuckets.set(key, list);
        }
      }
    }

    let groupIdx = 1;
    for (const [, evIds] of refBuckets.entries()) {
      if (evIds.length > 1) {
        matchedGroups.push({
          groupId: `grp_${groupIdx++}`,
          evidenceIds: evIds,
          matchedOn: ["referenceId"]
        });
      }
    }
    for (const [, evIds] of fallbackBuckets.entries()) {
      if (evIds.length > 1) {
        matchedGroups.push({
          groupId: `grp_${groupIdx++}`,
          evidenceIds: evIds,
          matchedOn: ["transactionDate", "amountInr"]
        });
      }
    }
  }

  const fieldsToCompare = [
    "amountInr",
    "transactionDate",
    "utrOrRrn",
    "upiRef",
    "paymentMethod",
    "debitStatus",
    "creditStatus",
    "reversalStatus",
    "reversalDate"
  ];

  const conflicts: EvidenceConflict[] = [];
  const unresolvedFacts: UnresolvedFact[] = [];
  const reconciledFacts: Record<string, ReconciledFieldValue> = {};

  for (const fieldPath of fieldsToCompare) {
    const fieldRecs = provenanceRecords.filter((r) => r.fieldPath === fieldPath);

    const userEdited = fieldRecs.find(
      (r) => r.verificationStatus === "USER_CORRECTED" || r.verificationStatus === "USER_CONFIRMED"
    );

    const populated = fieldRecs.filter(
      (r) =>
        r.normalisedValue !== null &&
        r.normalisedValue !== undefined &&
        r.normalisedValue !== "UNKNOWN"
    );

    const distinctValues = new Map<string, { evidenceId: string; sourceLabel: string; value: unknown }>();
    for (const rec of populated) {
      const key = JSON.stringify(rec.normalisedValue);
      if (!distinctValues.has(key)) {
        distinctValues.set(key, {
          evidenceId: rec.evidenceId,
          sourceLabel: rec.sourceLabel,
          value: rec.normalisedValue
        });
      }
    }

    const hasConflict = distinctValues.size > 1;
    if (hasConflict) {
      conflicts.push({
        conflictId: `conf_${fieldPath}`,
        fieldPath,
        severity: "REVIEW_NEEDED",
        valuesByEvidence: Array.from(distinctValues.values()),
        verificationPrompt: `Sources show differing values for ${fieldPath}. Check the original documents and confirm which value is accurate before relying on it.`
      });
    }

    if (userEdited) {
      reconciledFacts[fieldPath] = {
        value: userEdited.normalisedValue,
        chosenEvidenceId: userEdited.evidenceId,
        isUserConfirmed: true,
        hasConflict
      };
    } else if (distinctValues.size === 1) {
      const only = Array.from(distinctValues.values())[0];
      reconciledFacts[fieldPath] = {
        value: only.value,
        chosenEvidenceId: only.evidenceId,
        isUserConfirmed: false,
        hasConflict: false
      };
    } else {
      reconciledFacts[fieldPath] = {
        value: null,
        isUserConfirmed: false,
        hasConflict
      };
      unresolvedFacts.push({
        fieldPath,
        reason: hasConflict
          ? `Conflicting values across evidence for ${fieldPath} require user verification.`
          : `No confirmed or non-unknown value found for ${fieldPath}.`
      });
    }
  }

  return {
    matchedGroups,
    duplicateEvidenceIds,
    conflicts,
    unresolvedFacts,
    reconciledFacts
  };
}
