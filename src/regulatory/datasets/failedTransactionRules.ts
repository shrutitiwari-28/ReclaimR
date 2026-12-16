import type {
  FailedTransactionRule,
  IncidentSubtypeCode,
  PaymentChannelCode
} from "../schemas/regulatoryTypes.ts";

export const FAILED_TRANSACTION_RULES: FailedTransactionRule[] = [
  {
    ruleId: "RBI_TAT_2019_ATM_CASH_NOT_DISPENSED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 1 (ATM including Micro-ATM)",
    paymentSystem: "ATM_MICRO_ATM",
    incidentSubtype: "CASH_NOT_DISPENSED_AFTER_DEBIT",
    description: "Account debited but cash not dispensed at ATM or Micro-ATM",
    tatValue: 5,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "ORIGINATOR_OR_ACCOUNT_HOLDER",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_CARD_TO_CARD_UNCREDITED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 2(a) (Card-to-Card transfer)",
    paymentSystem: "CARD_TO_CARD",
    incidentSubtype: "CARD_TO_CARD_BENEFICIARY_NOT_CREDITED",
    description: "Card account debited but beneficiary card account not credited",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Confirm whether beneficiary recipient vs. originator applies under credit-push vs. initiation general instructions."
  },
  {
    ruleId: "RBI_TAT_2019_CARD_POS_NO_CONFIRMATION",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 2(b) (Card Transaction — PoS)",
    paymentSystem: "CARD_POS",
    incidentSubtype: "POS_NO_MERCHANT_CONFIRMATION",
    description: "Account debited at PoS (including Cash at PoS) without merchant confirmation / charge-slip",
    tatValue: 5,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "ORIGINATOR_OR_ACCOUNT_HOLDER",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_CARD_ECOM_NO_CONFIRMATION",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 2(c) (Card Transaction — Card Not Present / e-commerce)",
    paymentSystem: "CARD_ECOMMERCE",
    incidentSubtype: "ECOMMERCE_NO_MERCHANT_CONFIRMATION",
    description: "Account debited for e-commerce (CNP) transaction without merchant confirmation",
    tatValue: 5,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "ORIGINATOR_OR_ACCOUNT_HOLDER",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_IMPS_BENEFICIARY_NOT_CREDITED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 3 (IMPS)",
    paymentSystem: "IMPS",
    incidentSubtype: "IMPS_BENEFICIARY_NOT_CREDITED",
    description: "Account debited but beneficiary account not credited in IMPS transfer",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "BENEFICIARY",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Verify beneficiary credit vs. originator reversal treatment under Annex Item 3 and General Instructions."
  },
  {
    ruleId: "RBI_TAT_2019_UPI_P2P_BENEFICIARY_NOT_CREDITED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 4(a) (Unified Payments Interface — Funds Transfer)",
    paymentSystem: "UPI_P2P",
    incidentSubtype: "UPI_P2P_BENEFICIARY_NOT_CREDITED",
    description: "Account debited but beneficiary account not credited in UPI funds transfer",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "BENEFICIARY",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Verify beneficiary credit vs. originator reversal treatment under Annex Item 4(a) and General Instructions."
  },
  {
    ruleId: "RBI_TAT_2019_UPI_MERCHANT_NO_CONFIRMATION",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 4(b) (Unified Payments Interface — Merchant Transaction)",
    paymentSystem: "UPI_MERCHANT",
    incidentSubtype: "UPI_MERCHANT_NO_CONFIRMATION",
    description: "Account debited but transaction confirmation not received at merchant location",
    tatValue: 5,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "ORIGINATOR_OR_ACCOUNT_HOLDER",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_AEPS_DEBIT_UNCREDITED_OR_UNCONFIRMED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 5 (Aadhaar Enabled Payment System — AEPS)",
    paymentSystem: "AEPS",
    incidentSubtype: "AEPS_DEBIT_UNCREDITED_OR_UNCONFIRMED",
    description: "Account debited but beneficiary account not credited or merchant confirmation not received in AEPS",
    tatValue: 5,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "PARTIALLY_VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Annex Item 5 contains separate AEPS sub-rows and responsible-party rules; verify exact sub-clause and recipient manually."
  },
  {
    ruleId: "RBI_TAT_2019_APBS_CREDIT_DELAYED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 6 (Aadhaar Payment Bridge System — APBS)",
    paymentSystem: "APBS",
    incidentSubtype: "APBS_BENEFICIARY_CREDIT_DELAYED",
    description: "Delay in crediting beneficiary account under APBS",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "BENEFICIARY",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_NACH_CREDIT_OR_REVERSAL_DELAYED",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 7(a) (National Automated Clearing House — Credit / Reversal Delay)",
    paymentSystem: "NACH",
    incidentSubtype: "NACH_CREDIT_OR_REVERSAL_DELAYED",
    description: "Delay in crediting beneficiary account or reversal of amount under NACH",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Distinguish delayed beneficiary credit vs. reversal of uncredited transaction under Annex Item 7(a)."
  },
  {
    ruleId: "RBI_TAT_2019_NACH_DEBIT_DESPITE_REVOCATION",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 7(b) (National Automated Clearing House — Mandate Revoked)",
    paymentSystem: "NACH",
    incidentSubtype: "NACH_DEBIT_DESPITE_REVOCATION",
    description: "Account debited despite revocation of debit mandate with the bank by the customer",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "ORIGINATOR_OR_ACCOUNT_HOLDER",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "VERIFIED",
    lastReviewedDate: "2026-12-16"
  },
  {
    ruleId: "RBI_TAT_2019_PPI_OFF_US",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 8(a) (Prepaid Payment Instruments — Off-Us)",
    paymentSystem: "PPI_OFF_US",
    incidentSubtype: "PPI_OFF_US_DEBIT_UNREVERSED",
    description: "Off-Us PPI transaction governed by underlying payment system TAT",
    tatValue: null,
    tatUnit: "RAIL_SPECIFIC",
    compensationPerDayInr: 100,
    eligibleRecipient: "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "PARTIALLY_VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Off-Us PPI TAT depends on underlying payment system (UPI, card network, IMPS) and specific sub-incident."
  },
  {
    ruleId: "RBI_TAT_2019_PPI_ON_US",
    ruleVersion: "2019.1",
    sourceId: "RBI_TAT_2019_67",
    sourceClause: "Annex, Item 8(b) (Prepaid Payment Instruments — On-Us)",
    paymentSystem: "PPI_ON_US",
    incidentSubtype: "PPI_ON_US_DEBIT_UNREVERSED",
    description: "On-Us PPI transaction where beneficiary PPI is not credited or debit is unconfirmed",
    tatValue: 1,
    tatUnit: "CALENDAR_DAYS",
    compensationPerDayInr: 100,
    eligibleRecipient: "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW",
    requiresDomesticScope: true,
    effectiveFrom: "2019-10-15",
    effectiveTo: null,
    verificationStatus: "PARTIALLY_VERIFIED",
    lastReviewedDate: "2026-12-16",
    manualReviewReasonIfAny:
      "Verify exact On-Us PPI sub-row (uncredited beneficiary PPI vs. merchant confirmation) in Annex Item 8(b)."
  }
];

export function findFailedTransactionRule(params: {
  paymentSystem: PaymentChannelCode;
  incidentSubtype?: IncidentSubtypeCode;
  transactionDate: string;
}): FailedTransactionRule | null {
  const matches = FAILED_TRANSACTION_RULES.filter((rule) => {
    const channelMatch = rule.paymentSystem === params.paymentSystem;
    const subtypeMatch = params.incidentSubtype
      ? rule.incidentSubtype === params.incidentSubtype
      : true;
    const afterStart = params.transactionDate >= rule.effectiveFrom;
    const beforeEnd = rule.effectiveTo === null || params.transactionDate <= rule.effectiveTo;
    return channelMatch && subtypeMatch && afterStart && beforeEnd;
  });

  if (matches.length > 0) return matches[0];

  const fallbackChannel = FAILED_TRANSACTION_RULES.filter(
    (rule) =>
      rule.paymentSystem === params.paymentSystem &&
      params.transactionDate >= rule.effectiveFrom &&
      (rule.effectiveTo === null || params.transactionDate <= rule.effectiveTo)
  );
  return fallbackChannel[0] ?? null;
}
