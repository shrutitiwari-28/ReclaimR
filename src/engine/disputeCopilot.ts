import rulesData from "../data/rules.json" with { type: "json" };
import type { ClaimEvaluation, ClaimInput, TxnType } from "./ruleEngine.ts";
import type { EscalationLevel, LocaleCode } from "./complaintLetter.ts";

export type BankReasonCategory =
  | "Claimed Beneficiary Credited"
  | "Blamed Customer/Merchant"
  | "Cited Internal TAT"
  | "Generic Closure Without Reason"
  | "Out of Scope / Fraud Allegation"
  | "Other";

export type RecommendedNextAction =
  | "DEMAND_SWITCH_PROOF"
  | "ESCALATE_TO_NODAL_OFFICER"
  | "FILE_RBI_OMBUDSMAN"
  | "SUBMIT_MISSING_INFO";

export interface BankReplyAnalysis {
  bankReasonCategory: BankReasonCategory;
  bankClaimedFacts: string[];
  jargonDecoded: string;
  weaknessesAndContradictions: string[];
  missingBankProof: string[];
  quotedRejectionExcerpt?: string;
  source: "gemini" | "local_heuristic";
}

export interface DeterministicCrossCheck {
  category: BankReasonCategory;
  circular: string;
  circularDate: string;
  ombudsmanScheme: string;
  channelLabel: string;
  prescribedTatDays: number | null;
  deadline: string | null;
  lateDays: number;
  compensationInr: number;
  recommendedAction: RecommendedNextAction;
  recommendedEscalationLevel: EscalationLevel;
  rbiClauseSummary: string;
  deterministicCounterArgument: string;
  requiredDocumentaryProof: string[];
  contradictions: string[];
}

export interface RebuttalLetterPayload {
  locale: LocaleCode;
  level: EscalationLevel;
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  analysis: BankReplyAnalysis;
  crossCheck: DeterministicCrossCheck;
  customerName?: string;
}

function getChannelInfo(type: TxnType | null): { tatDays: number | null; label: string } {
  if (!type) {
    return { tatDays: null, label: "Failed Electronic Payment" };
  }
  const ch = rulesData.channels[type];
  return { tatDays: ch.tatDays, label: ch.label };
}

function getChannelSpecificProof(type: TxnType | null): string[] {
  switch (type) {
    case "UPI_P2P":
      return [
        "NPCI UPI switch settlement & response log (RRN/UTR) showing final transaction status",
        "Beneficiary bank credit confirmation with exact credit timestamp and settlement reference"
      ];
    case "IMPS":
      return [
        "NPCI IMPS switch settlement log and beneficiary bank credit confirmation (RRN)",
        "Timestamped auto-reversal audit trail showing when reversal was initiated"
      ];
    case "UPI_MERCHANT":
      return [
        "Acquirer / merchant settlement confirmation with UTR and settlement batch date",
        "NPCI UPI switch log proving merchant receipt or auto-reversal initiation timestamp"
      ];
    case "ATM":
      return [
        "ATM Electronic Journal (EJ) log, switch log, and cash tally / excess cash certificate",
        "Timestamped auto-reversal credit log showing compliance with T+5 calendar days"
      ];
    case "CARD":
      return [
        "Acquirer / card network (RuPay/Visa/Mastercard) settlement log and chargeback/reversal audit trail",
        "Timestamped proof of auto-reversal or confirmed merchant settlement"
      ];
    default:
      return [
        "Payment switch (NPCI/network) settlement log with UTR/RRN and final status",
        "Timestamped reversal audit trail and statutory compensation calculation sheet"
      ];
  }
}

/**
 * Deterministic cross-check that NEVER lets AI invent or override RBI rules.
 * Maps the extracted bank rejection category against Phase 1 ClaimEvaluation and rules.json.
 */
export function crossCheckBankReply(
  analysis: BankReplyAnalysis,
  claim: ClaimInput,
  evaluation: ClaimEvaluation
): DeterministicCrossCheck {
  const { tatDays, label: channelLabel } = getChannelInfo(claim.type);
  const tatLabel = tatDays !== null ? `T+${tatDays} calendar days` : "prescribed calendar-day TAT";
  const deadlineText = evaluation.deadline ?? "N/A";
  const compPerDay = rulesData.compensationPerDayInr;
  const totalComp = evaluation.compensationInr;
  const lateDays = evaluation.lateDays;
  const circular = rulesData.circular;

  const baseProof = getChannelSpecificProof(claim.type);
  const contradictions: string[] = [];

  if (evaluation.status === "OVERDUE_CLAIM_READY" && totalComp > 0) {
    contradictions.push(
      `Statutory TAT breach verified: deadline ${deadlineText} (${tatLabel}) has passed by ${lateDays} calendar day(s), accruing ₹${totalComp} at ₹${compPerDay}/day under ${circular}.`
    );
  } else if (evaluation.status === "REVERSED_CHECK_PENALTY" && totalComp > 0) {
    contradictions.push(
      `Delayed reversal verified: principal was reversed on ${claim.reversalDate ?? "stated date"} — ${lateDays} day(s) past ${deadlineText} — triggering ₹${totalComp} statutory delay compensation (₹${compPerDay}/day) regardless of principal refund.`
    );
  }

  let recommendedAction: RecommendedNextAction = "ESCALATE_TO_NODAL_OFFICER";
  let recommendedEscalationLevel: EscalationLevel = "L1_NODAL";
  let rbiClauseSummary = "";
  let deterministicCounterArgument = "";
  let requiredDocumentaryProof = [...baseProof];

  if (evaluation.status === "INSUFFICIENT_EVIDENCE") {
    recommendedAction = "SUBMIT_MISSING_INFO";
    recommendedEscalationLevel = "L1_NODAL";
    rbiClauseSummary = `${circular} requires verified debit, non-credit, and reversal status before quantifying TAT compensation.`;
    deterministicCounterArgument = `Before escalating the bank's "${analysis.bankReasonCategory}" response, confirm the missing claim fields (${evaluation.missingFields.join(", ")}) so the exact ${tatLabel} deadline and ₹${compPerDay}/day compensation can be enforced without ambiguity.`;
    contradictions.push(
      `Claim evaluation is currently INSUFFICIENT_EVIDENCE due to unconfirmed fields: ${evaluation.missingFields.join(", ")}.`
    );
  } else {
    switch (analysis.bankReasonCategory) {
      case "Claimed Beneficiary Credited": {
        recommendedAction = "DEMAND_SWITCH_PROOF";
        recommendedEscalationLevel = "L1_NODAL";
        rbiClauseSummary = `${circular} (${channelLabel}): Failed transactions where sender is debited and beneficiary is not credited must auto-reverse within ${tatLabel}, else ₹${compPerDay}/day penalty applies.`;
        deterministicCounterArgument = `The bank asserts the beneficiary/merchant was credited without furnishing verifiable settlement evidence. Since my account was debited and beneficiary credit is unconfirmed, the bank bears the burden of producing the NPCI/network switch settlement log and beneficiary credit confirmation. Absent documentary proof of timely credit, the transaction remains an unreversed failed debit past ${deadlineText} (${lateDays} late day(s); ₹${totalComp} statutory compensation due under ${circular}).`;
        if (claim.beneficiaryCredited === false) {
          contradictions.push(
            "Direct factual conflict: bank claims beneficiary was credited, whereas verified claim records confirm beneficiary/merchant did not receive the funds."
          );
        }
        requiredDocumentaryProof = [
          ...baseProof,
          "Written beneficiary bank / acquirer confirmation proving final credit to the recipient account"
        ];
        break;
      }

      case "Blamed Customer/Merchant": {
        recommendedAction = "DEMAND_SWITCH_PROOF";
        recommendedEscalationLevel = "L1_NODAL";
        rbiClauseSummary = `${circular} mandates automatic reversal by the bank/PSP within ${tatLabel} without requiring the customer to chase the merchant or beneficiary bank.`;
        deterministicCounterArgument = `Shifting responsibility onto the customer or merchant violates the auto-reversal mandate of ${circular}. Under RBI's Harmonisation of TAT framework, payment system participants must reconcile and auto-reverse failed debits within ${tatLabel} (deadline: ${deadlineText}) and pay ₹${compPerDay}/day proactively for delays (currently ${lateDays} day(s) = ₹${totalComp}).`;
        contradictions.push(
          `Policy violation: ${circular} places the auto-reversal duty on the bank/PSP, not the customer or merchant.`
        );
        requiredDocumentaryProof = [
          ...baseProof,
          "Inter-bank / NPCI dispute raising reference number (e.g., UDIR / chargeback ticket ID) proving the bank acted within TAT"
        ];
        break;
      }

      case "Cited Internal TAT": {
        recommendedAction = "ESCALATE_TO_NODAL_OFFICER";
        recommendedEscalationLevel = "L1_NODAL";
        rbiClauseSummary = `${circular} enforces strict calendar-day TAT (${tatLabel}) — bank internal working-day timelines cannot override RBI statutory deadlines.`;
        deterministicCounterArgument = `The bank's internal turnaround timeline cannot supersede RBI's binding statutory directive ${circular} (dated ${rulesData.circularDate}), which prescribes ${tatLabel} calculated strictly in calendar days (deadline: ${deadlineText}). Any delay beyond ${deadlineText} attracts mandatory ₹${compPerDay}/day compensation (${lateDays} day(s) = ₹${totalComp}) without waiting for customer follow-up.`;
        contradictions.push(
          `Regulatory override: bank cited an internal/working-day SLA, whereas ${circular} mandates ${tatLabel} in calendar days (deadline ${deadlineText}).`
        );
        requiredDocumentaryProof = [
          "System timestamped log of auto-reversal initiation and credit date",
          `Written breakdown of ₹${compPerDay}/day statutory delay compensation credit (₹${totalComp})`
        ];
        break;
      }

      case "Generic Closure Without Reason": {
        recommendedAction = "FILE_RBI_OMBUDSMAN";
        recommendedEscalationLevel = "L2_OMBUDSMAN";
        rbiClauseSummary = `${circular} + ${rulesData.ombudsmanScheme}: Unreasoned ticket closure without reversal proof or compensation credit constitutes deficiency in service.`;
        deterministicCounterArgument = `Closing the complaint with a generic template response—without providing switch settlement logs, reversal status, or addressing the ₹${totalComp} statutory compensation (${lateDays} late day(s) past ${deadlineText} at ₹${compPerDay}/day under ${circular})—constitutes a deficient resolution eligible for escalation under ${rulesData.ombudsmanScheme} (cms.rbi.org.in).`;
        contradictions.push(
          `Deficient closure: bank closed the dispute without addressing the ${tatLabel} deadline (${deadlineText}) or ₹${totalComp} statutory compensation.`
        );
        requiredDocumentaryProof = [
          ...baseProof,
          "Reasoned speaking order addressing both principal reversal and ₹100/day RBI TAT penalty"
        ];
        break;
      }

      case "Out of Scope / Fraud Allegation": {
        if (claim.unauthorizedFraud) {
          recommendedAction = "FILE_RBI_OMBUDSMAN";
          recommendedEscalationLevel = "L2_OMBUDSMAN";
          rbiClauseSummary = `Unauthorised electronic banking disputes are governed by RBI's Customer Protection (Limiting Liability) framework and ${rulesData.ombudsmanScheme}, not TAT Circular ${circular}.`;
          deterministicCounterArgument = `While unauthorised fraud falls outside TAT Circular ${circular}, the bank cannot summarily close the matter without investigating unauthorised debit liability under RBI's Customer Protection circular and providing a reasoned order. Escalate under ${rulesData.ombudsmanScheme} with full dispute logs.`;
        } else {
          recommendedAction = "ESCALATE_TO_NODAL_OFFICER";
          recommendedEscalationLevel = "L1_NODAL";
          rbiClauseSummary = `${circular} governs failed electronic transactions where the customer authorised the payment, account was debited, and beneficiary was not credited.`;
          deterministicCounterArgument = `The bank has improperly misclassified a failed/technical payment transaction as a fraud/unauthorised dispute to evade ${circular}. I initiated this ${channelLabel} transaction myself on ${claim.date ?? "N/A"}, my account was debited, and the transaction failed to settle. Therefore, the mandatory ${tatLabel} auto-reversal deadline (${deadlineText}) and ₹${compPerDay}/day compensation (${lateDays} day(s) = ₹${totalComp}) strictly apply.`;
          contradictions.push(
            `Misclassification conflict: bank labelled the dispute as fraud/out-of-scope, whereas verified facts confirm an authorised failed payment covered by ${circular}.`
          );
        }
        requiredDocumentaryProof = [
          ...baseProof,
          "Written justification for reclassifying a technical payment failure as an unauthorised/fraud dispute"
        ];
        break;
      }

      case "Other":
      default: {
        const shouldGoOmbudsman =
          evaluation.status === "OVERDUE_CLAIM_READY" &&
          lateDays >= rulesData.bankResponseDays;
        recommendedAction = shouldGoOmbudsman
          ? "FILE_RBI_OMBUDSMAN"
          : "ESCALATE_TO_NODAL_OFFICER";
        recommendedEscalationLevel = shouldGoOmbudsman ? "L2_OMBUDSMAN" : "L1_NODAL";
        rbiClauseSummary = `${circular} mandates ${tatLabel} auto-reversal and ₹${compPerDay}/day delay compensation for eligible failed transactions.`;
        deterministicCounterArgument = `The bank's reply fails to establish compliance with ${circular}. For this ${channelLabel} transaction (date: ${claim.date ?? "N/A"}), the statutory deadline was ${deadlineText}. With ${lateDays} calendar day(s) of delay, statutory compensation of ₹${totalComp} (₹${compPerDay}/day) must be credited alongside verified proof of reversal/settlement.`;
        break;
      }
    }
  }

  // Merge unique contradictions (deterministic first, then AI-extracted)
  const mergedContradictions = Array.from(
    new Set([...contradictions, ...analysis.weaknessesAndContradictions])
  );

  const mergedProof = Array.from(
    new Set([...requiredDocumentaryProof, ...analysis.missingBankProof])
  );

  return {
    category: analysis.bankReasonCategory,
    circular,
    circularDate: rulesData.circularDate,
    ombudsmanScheme: rulesData.ombudsmanScheme,
    channelLabel,
    prescribedTatDays: tatDays,
    deadline: evaluation.deadline,
    lateDays,
    compensationInr: totalComp,
    recommendedAction,
    recommendedEscalationLevel,
    rbiClauseSummary,
    deterministicCounterArgument,
    requiredDocumentaryProof: mergedProof,
    contradictions: mergedContradictions
  };
}

/**
 * Deterministic local fallback classifier used when offline or when GEMINI_API_KEY is not configured.
 */
export function classifyBankReplyLocally(
  replyText: string,
  locale: LocaleCode,
  claim: ClaimInput,
  evaluation: ClaimEvaluation
): BankReplyAnalysis {
  const text = replyText.trim();
  const lower = text.toLowerCase();

  let category: BankReasonCategory = "Other";
  if (
    /fraud|unauthori[sz]ed|scam|phishing|cyber|otp shared|out of scope/.test(lower)
  ) {
    category = "Out of Scope / Fraud Allegation";
  } else if (
    /successfully credited|beneficiary.*credited|credited to.*beneficiary|txn.*success|transaction.*successful|amount.*settled/.test(
      lower
    )
  ) {
    category = "Claimed Beneficiary Credited";
  } else if (
    /contact.*merchant|approach.*merchant|check with.*merchant|customer.*fault|beneficiary bank|contact.*receiver/.test(
      lower
    )
  ) {
    category = "Blamed Customer/Merchant";
  } else if (
    /working days|business days|internal tat|7 days|10 days|15 days|30 days|under process|please wait/.test(
      lower
    )
  ) {
    category = "Cited Internal TAT";
  } else if (
    /closed|resolved|no further action|regret|inconvenience|unable to assist|ticket.*closed/.test(
      lower
    )
  ) {
    category = "Generic Closure Without Reason";
  }

  const claimedFacts: string[] = [];
  const refMatches = text.match(/\b(?:SR|CRN|UTR|RRN|TICKET|REF)[#:\-\s]*[A-Z0-9]{5,24}\b/gi);
  if (refMatches) {
    claimedFacts.push(`Bank cited reference(s): ${Array.from(new Set(refMatches)).join(", ")}`);
  }
  const dateMatches = text.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g);
  if (dateMatches) {
    claimedFacts.push(`Date(s) mentioned in bank reply: ${Array.from(new Set(dateMatches)).join(", ")}`);
  }
  if (claimedFacts.length === 0 && text.length > 0) {
    claimedFacts.push(`Bank response summary: "${text.slice(0, 140)}${text.length > 140 ? "..." : ""}"`);
  }

  const decodedByLocale: Record<LocaleCode, Record<BankReasonCategory, string>> = {
    en: {
      "Claimed Beneficiary Credited":
        "The bank is saying the money reached the receiver/merchant, so they refuse to refund you—without showing the actual NPCI/switch settlement proof.",
      "Blamed Customer/Merchant":
        "The bank is telling you to chase the merchant or receiver yourself, even though RBI rules require the bank to auto-reverse failed payments.",
      "Cited Internal TAT":
        "The bank is quoting its own working-day waiting period, which is slower than RBI's binding calendar-day reversal deadline.",
      "Generic Closure Without Reason":
        "The bank closed your ticket with a standard template message and gave no proof, audit log, or explanation for the delay penalty.",
      "Out of Scope / Fraud Allegation":
        "The bank is treating your failed payment as a fraud/unauthorised dispute to avoid RBI's failed-transaction TAT compensation rules.",
      Other:
        "The bank has not confirmed reversal or ₹100/day statutory delay compensation with documentary switch proof."
    },
    hi: {
      "Claimed Beneficiary Credited":
        "बैंक दावा कर रहा है कि पैसा प्राप्तकर्ता/व्यापारी के खाते में पहुँच गया है, लेकिन उसने NPCI/स्विच सेटलमेंट का कोई प्रमाण नहीं दिया है।",
      "Blamed Customer/Merchant":
        "बैंक आपको स्वयं व्यापारी या प्राप्तकर्ता से संपर्क करने को कह रहा है, जबकि RBI नियम के अनुसार असफल भुगतान स्वतः रिवर्स करना बैंक की जिम्मेदारी है।",
      "Cited Internal TAT":
        "बैंक अपनी आंतरिक कार्य-दिवस (working days) अवधि बता रहा है, जबकि RBI की कैलेंडर-दिवस TAT समय-सीमा अनिवार्य है।",
      "Generic Closure Without Reason":
        "बैंक ने बिना किसी ठोस कारण, स्विच लॉग या ₹100/दिन मुआवज़े का जवाब दिए आपकी शिकायत बंद कर दी है।",
      "Out of Scope / Fraud Allegation":
        "बैंक आपके असफल लेनदेन को धोखाधड़ी (fraud) बताकर RBI TAT मुआवज़ा नियम से बचने की कोशिश कर रहा है।",
      Other:
        "बैंक ने अभी तक रिवर्सल या ₹100/दिन मुआवज़े का दस्तावेज़ी प्रमाण नहीं दिया है।"
    },
    mr: {
      "Claimed Beneficiary Credited":
        "बँक म्हणत आहे की रक्कम प्राप्तकर्त्याला/व्यापाऱ्याला मिळाली आहे, परंतु त्यांनी NPCI/स्विच सेटलमेंटचा कोणताही पुरावा दिलेला नाही.",
      "Blamed Customer/Merchant":
        "बँक तुम्हाला स्वतः व्यापाऱ्याशी संपर्क साधण्यास सांगत आहे, परंतु RBI नियमांनुसार अयशस्वी व्यवहार आपोआप परत करणे ही बँकेची जबाबदारी आहे.",
      "Cited Internal TAT":
        "बँक स्वतःची अंतर्गत कामाच्या दिवसांची (working days) मुदत सांगत आहे, पण RBI ची कॅलेंडर-दिवस TAT मुदत बंधनकारक आहे.",
      "Generic Closure Without Reason":
        "बँकेने कोणतेही ठोस कारण, स्विच लॉग किंवा ₹100/दिवस भरपाईचा उल्लेख न करता तुमची तक्रार बंद केली आहे.",
      "Out of Scope / Fraud Allegation":
        "बँक तुमचा अयशस्वी व्यवहार फसवणूक (fraud) म्हणून दाखवून RBI TAT भरपाई नियम टाळत आहे.",
      Other:
        "बँकेने अद्याप परतावा किंवा ₹100/दिवस भरपाईचा कागदोपत्री पुरावा दिलेला नाही."
    }
  };

  const weaknesses: string[] = [];
  if (evaluation.lateDays > 0) {
    weaknesses.push(
      `Bank reply omits statutory ₹100/day compensation for ${evaluation.lateDays} late calendar day(s) (₹${evaluation.compensationInr}).`
    );
  }
  if (!/utr|rrn|npci|ej log|switch/i.test(lower)) {
    weaknesses.push(
      "Bank reply provides no NPCI/network switch reference, RRN/UTR settlement trail, or audit timestamp."
    );
  }

  return {
    bankReasonCategory: category,
    bankClaimedFacts: claimedFacts,
    jargonDecoded: decodedByLocale[locale][category],
    weaknessesAndContradictions: weaknesses,
    missingBankProof: getChannelSpecificProof(claim.type),
    quotedRejectionExcerpt: text
      ? text.slice(0, 220)
      : `Bank rejected claim under category: ${category}`,
    source: "local_heuristic"
  };
}

/**
 * Generates a targeted rebuttal / escalation letter in EN, HI, or MR
 * quoting the bank's rejection reason, citing Phase 1 RBI rules, and demanding missing proof + compensation.
 */
export function buildRebuttalLetter(payload: RebuttalLetterPayload): {
  subject: string;
  body: string;
} {
  const { locale, level, claim, evaluation, analysis, crossCheck } = payload;
  const txnId = claim.txnId || "N/A";
  const amount = claim.amount ?? 0;
  const date = claim.date || "N/A";
  const bank = claim.bank || "Bank / Payment System Provider";
  const customer = payload.customerName || "Account Holder";
  const deadline = evaluation.deadline || "N/A";
  const lateDays = evaluation.lateDays;
  const compensation = evaluation.compensationInr;
  const circular = crossCheck.circular;
  const quote =
    analysis.quotedRejectionExcerpt?.trim() || analysis.bankReasonCategory;
  const proofBullets = crossCheck.requiredDocumentaryProof
    .map((p, idx) => `${idx + 1}. ${p}`)
    .join("\n");
  const contradictionBullets = crossCheck.contradictions
    .map((c) => `- ${c}`)
    .join("\n");

  if (locale === "hi") {
    const recipient =
      level === "L1_NODAL"
        ? `सेवा में,\nनोडल अधिकारी / प्रधान शिकायत निवारण अधिकारी,\n${bank}`
        : `सेवा में,\nलोकपाल (${crossCheck.ombudsmanScheme}),\ncms.rbi.org.in | टोल-फ्री: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `बैंक के अस्वीकृति उत्तर ("${analysis.bankReasonCategory}") का औपचारिक खंडन एवं ₹${compensation} TAT मुआवज़ा मांग — Txn ${txnId}`
        : `बैंक के अनुचित अस्वीकृति उत्तर के विरुद्ध लोकपाल अपील — Txn ${txnId} (${circular})`;

    const body = `${recipient}

विषय: ${subject}

मान्यवर/महोदया,

मैं अपने असफल भुगतान लेनदेन (Txn ID/UTR: ${txnId}, माध्यम: ${claim.type || "N/A"}, राशि: ₹${amount}, दिनांक: ${date}) के संबंध में बैंक के उत्तर का औपचारिक खंडन प्रस्तुत कर रहा/रही हूँ।

1. बैंक का दावा / अस्वीकृति श्रेणी: ${analysis.bankReasonCategory}
बैंक का उद्धृत उत्तर: "${quote}"

2. तथ्यात्मक एवं नियामक विसंगतियाँ (${circular}):
${contradictionBullets || "- बैंक का उत्तर RBI के अनिवार्य TAT परिपत्र के अनुरूप नहीं है।"}

3. नियामक आधार एवं देय मुआवज़ा:
${crossCheck.deterministicCounterArgument}
- निर्धारित TAT अंतिम तिथि: ${deadline}
- विलंब दिवस: ${lateDays} कैलेंडर दिन
- देय वैधानिक मुआवज़ा (₹100/दिन): ₹${compensation}

4. अपेक्षित दस्तावेज़ी प्रमाण एवं कार्यवाही:
कृपया 7 दिनों के भीतर निम्नलिखित दस्तावेज़ी प्रमाण उपलब्ध कराएं और लंबित राशि (यदि शेष हो) सहित ₹${compensation} विलंब मुआवज़ा मेरे खाते में जमा करें:
${proofBullets}

${level === "L2_OMBUDSMAN" ? `चूँकि बैंक ने बिना वैधानिक प्रमाण के संतोषजनक समाधान नहीं दिया है, मैं ${crossCheck.ombudsmanScheme} के अंतर्गत इस प्रकरण को लोकपाल के समक्ष प्रस्तुत कर रहा/रही हूँ।\n\n` : ""}भवदीय,
${customer}`;

    return { subject, body };
  }

  if (locale === "mr") {
    const recipient =
      level === "L1_NODAL"
        ? `प्रति,\nनोडल अधिकारी / मुख्य तक्रार निवारण अधिकारी,\n${bank}`
        : `प्रति,\nलोकपाल (${crossCheck.ombudsmanScheme}),\ncms.rbi.org.in | टोल-फ्री: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `बँकेच्या नकार उत्तराचे ("${analysis.bankReasonCategory}") औपचारिक खंडन व ₹${compensation} TAT भरपाई मागणी — Txn ${txnId}`
        : `बँकेच्या अयोग्य उत्तराविरुद्ध लोकपाल तक्रार — Txn ${txnId} (${circular})`;

    const body = `${recipient}

विषय: ${subject}

महोदय/महोदया,

माझ्या अयशस्वी व्यवहाराबाबत (Txn ID/UTR: ${txnId}, प्रकार: ${claim.type || "N/A"}, रक्कम: ₹${amount}, दिनांक: ${date}) बँकेने दिलेल्या उत्तराचे मी औपचारिक खंडन सादर करत आहे.

1. बँकेचे कारण / श्रेणी: ${analysis.bankReasonCategory}
बँकेचे उद्धृत उत्तर: "${quote}"

2. तथ्यात्मक व नियामक विसंगती (${circular}):
${contradictionBullets || "- बँकेचे उत्तर RBI च्या बंधनकारक TAT परिपत्रकाशी विसंगत आहे."}

3. नियामक आधार व देय भरपाई:
${crossCheck.deterministicCounterArgument}
- विहित TAT अंतिम मुदत: ${deadline}
- विलंब दिवस: ${lateDays} कॅलेंडर दिवस
- देय वैधानिक भरपाई (₹100/दिवस): ₹${compensation}

4. आवश्यक कागदोपत्री पुरावे व मागणी:
कृपया खालील कागदोपत्री पुरावे सादर करावेत आणि प्रलंबित मूळ रक्कम (असल्यास) तसेच ₹${compensation} विलंब भरपाई खात्यात जमा करावी:
${proofBullets}

${level === "L2_OMBUDSMAN" ? `बँकेने योग्य पुराव्याशिवाय समाधानकारक तोडगा न दिल्याने ${crossCheck.ombudsmanScheme} अंतर्गत ही तक्रार लोकपालांकडे सादर करत आहे.\n\n` : ""}आपला/आपली विश्वासू,
${customer}`;

    return { subject, body };
  }

  const recipient =
    level === "L1_NODAL"
      ? `To,\nThe Principal Nodal Officer / Grievance Redressal Cell,\n${bank}`
      : `To,\nThe Office of the Ombudsman (${crossCheck.ombudsmanScheme}),\ncms.rbi.org.in | Toll-Free: 14448`;

  const subject =
    level === "L1_NODAL"
      ? `Formal Rebuttal to Bank Rejection ("${analysis.bankReasonCategory}") & Demand for ₹${compensation} TAT Compensation — Txn ${txnId}`
      : `RBI Ombudsman Escalation Against Deficient Bank Rejection ("${analysis.bankReasonCategory}") — Txn ${txnId}`;

  const body = `${recipient}

Subject: ${subject}

Respected Sir/Madam,

I write to formally rebut the bank's response regarding my failed payment transaction:
- Channel: ${crossCheck.channelLabel} (${claim.type || "N/A"})
- Transaction ID / UTR: ${txnId}
- Transaction Date (T): ${date}
- Amount Debited: ₹${amount}
- Statutory TAT Deadline: ${deadline}
- Calendar Days Late: ${lateDays}
- Statutory Compensation Due (₹100/day): ₹${compensation}

1. Bank's Rejection Reason (${analysis.bankReasonCategory}):
"${quote}"

2. Contradictions & Regulatory Deficiencies (${circular}):
${contradictionBullets || `- The bank's reply fails to demonstrate compliance with ${circular}.`}

3. Deterministic RBI Mandate:
${crossCheck.deterministicCounterArgument}

4. Specific Documentary Proof & Relief Demanded:
Kindly furnish the following documentary records and credit the pending principal (if unreversed) along with ₹${compensation} statutory delay compensation within 7 days:
${proofBullets}

${level === "L2_OMBUDSMAN" ? `As the bank's reply fails to resolve the claim or substantiate its denial with switch-level documentary proof, I am escalating this dispute under ${crossCheck.ombudsmanScheme}.\n\n` : "If this matter is not resolved with documentary proof and statutory compensation credit, I will escalate the complete evidence packet to the RBI Ombudsman (cms.rbi.org.in).\n\n"}Sincerely,
${customer}`;

  return { subject, body };
}
