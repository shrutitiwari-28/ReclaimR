import type { ClaimEvaluation, ClaimInput } from "./ruleEngine.ts";

export type LocaleCode = "en" | "hi" | "mr";
export type EscalationLevel = "L1_NODAL" | "L2_OMBUDSMAN";

export interface ComplaintLetterPayload {
  locale: LocaleCode;
  level: EscalationLevel;
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  customerName?: string;
  accountLast4?: string;
  orgBranding?: {
    orgName?: string;
    counselorName?: string;
    caseRefPrefix?: string;
  };
}

function buildOrgLetterheadPrefix(
  orgBranding?: ComplaintLetterPayload["orgBranding"],
  txnId?: string
): string {
  if (!orgBranding?.orgName?.trim()) return "";
  const lines = [`=== ${orgBranding.orgName.trim().toUpperCase()} ===`];
  const refPrefix = orgBranding.caseRefPrefix?.trim();
  if (refPrefix) {
    lines.push(`Desk Case Ref: ${refPrefix}-${txnId && txnId !== "N/A" ? txnId : "DRAFT"}`);
  }
  if (orgBranding.counselorName?.trim()) {
    lines.push(`Assisted by Consumer Counselor: ${orgBranding.counselorName.trim()}`);
  }
  lines.push("----------------------------------------");
  return `${lines.join("\n")}\n\n`;
}

export function buildComplaintLetter(payload: ComplaintLetterPayload): {
  subject: string;
  body: string;
} {
  const { locale, level, claim, evaluation } = payload;
  const txnId = claim.txnId || "N/A";
  const amount = claim.amount ?? 0;
  const date = claim.date || "N/A";
  const deadline = evaluation.deadline || "N/A";
  const lateDays = evaluation.lateDays;
  const compensation = evaluation.compensationInr;
  const bank = claim.bank || "Bank / Payment System Provider";
  const circular = evaluation.circular;
  const customer = payload.customerName || "Account Holder";
  const orgPrefix = buildOrgLetterheadPrefix(payload.orgBranding, txnId);
  const reversalInfo =
    claim.reversed === "yes"
      ? `Principal reversed on ${claim.reversalDate || "stated date"}`
      : "Principal not yet reversed";

  if (locale === "hi") {
    const levelLine =
      level === "L1_NODAL"
        ? `सेवा में,\nनोडल अधिकारी / शिकायत निवारण प्रकोष्ठ,\n${bank}`
        : `सेवा में,\nलोकपाल (RBI Integrated Ombudsman Scheme, 2026),\ncms.rbi.org.in | हेल्पलाइन: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `असफल लेनदेन (${txnId}) पर TAT देरी और ₹${compensation} मुआवज़े हेतु शिकायत (${circular})`
        : `बैंक द्वारा समाधान/मुआवज़ा न मिलने पर लोकपाल शिकायत — लेनदेन ${txnId} (${circular})`;

    const body = `${levelLine}

विषय: ${subject}

मान्यवर/महोदया,

मेरा लेनदेन संदर्भ (Txn ID: ${txnId}, राशि: ₹${amount}, दिनांक: ${date}, माध्यम: ${claim.type || "N/A"}) असफल रहा और मेरे खाते से राशि कट गई।

भारतीय रिज़र्व बैंक के परिपत्र (${circular}) के अनुसार निर्धारित समय-सीमा (TAT) तिथि ${deadline} थी। स्थिति: ${reversalInfo}। निर्धारित समय-सीमा से ${lateDays} दिन की देरी के आधार पर ₹100/दिन की दर से ₹${compensation} मुआवज़ा देय है।

${level === "L2_OMBUDSMAN" ? "बैंक स्तर पर उचित समाधान/मुआवज़ा न मिलने के कारण मैं RB-IOS, 2026 के अंतर्गत यह शिकायत प्रस्तुत कर रहा/रही हूँ।\n\n" : ""}कृपया असफल राशि की स्थिति (यदि शेष हो) और ₹${compensation} विलंब मुआवज़ा मेरे खाते में जमा करें।

भवदीय,
${customer}`;

    return { subject, body: `${orgPrefix}${body}` };
  }

  if (locale === "mr") {
    const levelLine =
      level === "L1_NODAL"
        ? `प्रति,\nनोडल अधिकारी / तक्रार निवारण कक्ष,\n${bank}`
        : `प्रति,\nलोकपाल (RBI Integrated Ombudsman Scheme, 2026),\ncms.rbi.org.in | हेल्पलाइन: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `अयशस्वी व्यवहार (${txnId}) TAT विलंब व ₹${compensation} भरपाईबाबत तक्रार (${circular})`
        : `बँकेकडून तोडगा/भरपाई न मिळाल्याने लोकपाल तक्रार — व्यवहार ${txnId} (${circular})`;

    const body = `${levelLine}

विषय: ${subject}

महोदय/महोदया,

माझा व्यवहार क्रमांक (Txn ID: ${txnId}, रक्कम: ₹${amount}, दिनांक: ${date}, प्रकार: ${claim.type || "N/A"}) अयशस्वी ठरला आणि रक्कम खात्यातून वजा झाली.

रिझर्व्ह बँकेच्या परिपत्रकानुसार (${circular}) विहित TAT अंतिम मुदत ${deadline} होती. सद्यस्थिती: ${reversalInfo}. मुदतीनंतर ${lateDays} दिवस विलंब झाल्याने ₹१००/दिवस दराने ₹${compensation} भरपाई देय आहे.

${level === "L2_OMBUDSMAN" ? "बँकेकडे तक्रार करूनही समाधानकारक उत्तर/भरपाई न मिळाल्याने RB-IOS, 2026 अंतर्गत ही तक्रार सादर करत आहे.\n\n" : ""}कृपया रक्कम परतावा स्थिती तपासून ₹${compensation} विलंब भरपाई खात्यात जमा करावी.

आपला/आपली विश्वासू,
${customer}`;

    return { subject, body: `${orgPrefix}${body}` };
  }

  const headerBlock =
    level === "L1_NODAL"
      ? `To,\nThe Nodal Officer / Grievance Redressal Cell,\n${bank}`
      : `To,\nThe Office of the Ombudsman (RB-IOS, 2026),\ncms.rbi.org.in | Toll-Free: 14448`;

  const subject =
    level === "L1_NODAL"
      ? `Complaint for Failed Txn (${txnId}) TAT Delay & ₹${compensation} Compensation — ${circular}`
      : `Ombudsman Escalation for Unresolved Failed Txn (${txnId}) — ${circular}`;

  const body = `${headerBlock}

Subject: ${subject}

Respected Sir/Madam,

I submit this complaint regarding a failed payment transaction where my account was debited:
- Channel: ${claim.type || "N/A"}
- Transaction ID / UTR: ${txnId}
- Transaction Date (T): ${date}
- Amount: ₹${amount}
- Reversal Status: ${reversalInfo}

Under RBI Circular ${circular} (calendar-day TAT framework), the prescribed reversal deadline was ${deadline}. Based on ${lateDays} day(s) beyond the prescribed TAT, statutory compensation at ₹100 per day equals ₹${compensation}.

${level === "L2_OMBUDSMAN" ? "As the bank has not resolved the matter / credited due compensation within the stipulated period, I am escalating under the Reserve Bank – Integrated Ombudsman Scheme, 2026 (within the applicable filing window).\n\n" : ""}Kindly confirm the settlement/reversal status and credit the applicable ₹${compensation} delay compensation to my account.

Sincerely,
${customer}`;

  return { subject, body: `${orgPrefix}${body}` };
}
