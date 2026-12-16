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

    return { subject, body };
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

    return { subject, body };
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

  return { subject, body };
}

export interface CaseEscalationLetterPayload {
  locale: LocaleCode;
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  bankComplaintDate?: string | null;
  bankComplaintRef?: string | null;
  daysElapsedSinceComplaint?: number | null;
  bankReplyDate?: string | null;
  bankReplySummary?: string | null;
  bankReplyUnsatisfactory?: boolean;
  liveLateDays: number;
  liveAccruedCompensationInr: number;
  asOfDate: string;
  customerName?: string;
}

export function buildNodalEscalationNotice(payload: CaseEscalationLetterPayload): {
  subject: string;
  body: string;
} {
  const {
    locale,
    claim,
    evaluation,
    bankComplaintDate,
    bankComplaintRef,
    daysElapsedSinceComplaint,
    liveLateDays,
    liveAccruedCompensationInr,
    asOfDate
  } = payload;

  const bank = claim.bank || "Bank / Payment System Provider";
  const txnId = claim.txnId || "N/A";
  const amount = claim.amount ?? 0;
  const txnDate = claim.date || "N/A";
  const deadline = evaluation.deadline || "N/A";
  const circular = evaluation.circular;
  const docket = bankComplaintRef?.trim() || "N/A";
  const filedDate = bankComplaintDate || "N/A";
  const elapsed = daysElapsedSinceComplaint ?? 0;
  const customer = payload.customerName || "Account Holder";
  const principalStatus =
    claim.reversed === "yes"
      ? `Principal reversed on ${claim.reversalDate || "stated date"} (delay compensation still due)`
      : `Principal ₹${amount} still unreversed`;

  if (locale === "hi") {
    const subject = `नोडल अधिकारी अनुस्मारक / एस्केलेशन — शिकायत संख्या ${docket} (Txn ${txnId}) एवं ₹${liveAccruedCompensationInr} TAT मुआवज़ा`;
    const body = `सेवा में,
प्रधान नोडल अधिकारी (Principal Nodal Officer),
${bank}

विषय: ${subject}

मान्यवर/महोदया,

यह नोटिस दिनांक ${filedDate} को दर्ज मेरी पूर्व लिखित शिकायत (संदर्भ/डॉकेट संख्या: ${docket}) के अनुवर्ती एस्केलेशन के रूप में प्रस्तुत है। शिकायत दर्ज किए हुए ${elapsed} कैलेंडर दिन बीत चुके हैं और अभी तक वैधानिक समाधान नहीं मिला है।

लेनदेन विवरण:
- माध्यम: ${claim.type || "N/A"} | Txn ID/UTR: ${txnId}
- लेनदेन दिनांक: ${txnDate} | राशि: ₹${amount}
- मूल राशि स्थिति: ${principalStatus}
- RBI TAT अंतिम तिथि (${circular}): ${deadline}
- दिनांक ${asOfDate} तक कुल विलंब: ${liveLateDays} कैलेंडर दिन
- संचित वैधानिक मुआवज़ा (₹100/दिन): ₹${liveAccruedCompensationInr}

कृपया RBI परिपत्र DPSS.CO.PD.No.629/02.01.014/2019-20 के अंतर्गत लंबित मूल राशि (यदि शेष हो) तथा ₹${liveAccruedCompensationInr} विलंब मुआवज़ा शीघ्र मेरे खाते में जमा करें। 30 दिनों के भीतर संतोषजनक समाधान न मिलने पर यह प्रकरण RBI एकीकृत लोकपाल (cms.rbi.org.in) को भेजा जाएगा।

भवदीय,
${customer}`;
    return { subject, body };
  }

  if (locale === "mr") {
    const subject = `नोडल अधिकारी पाठपुरावा / एस्केलेशन नोटीस — तक्रार क्र. ${docket} (Txn ${txnId}) व ₹${liveAccruedCompensationInr} TAT भरपाई`;
    const body = `प्रति,
मुख्य नोडल अधिकारी (Principal Nodal Officer),
${bank}

विषय: ${subject}

महोदय/महोदया,

दिनांक ${filedDate} रोजी दाखल केलेल्या माझ्या लिखित तक्रारीचा (डॉकेट/संदर्भ क्र.: ${docket}) हा औपचारिक पाठपुरावा आहे. तक्रार नोंदवून ${elapsed} कॅलेंडर दिवस उलटूनही समाधानकारक तोडगा मिळालेला नाही.

व्यवहार तपशील:
- प्रकार: ${claim.type || "N/A"} | Txn ID/UTR: ${txnId}
- व्यवहार दिनांक: ${txnDate} | रक्कम: ₹${amount}
- मूळ रक्कम स्थिती: ${principalStatus}
- RBI TAT अंतिम मुदत (${circular}): ${deadline}
- दिनांक ${asOfDate} पर्यंत विलंब: ${liveLateDays} कॅलेंडर दिवस
- संचित वैधानिक भरपाई (₹100/दिवस): ₹${liveAccruedCompensationInr}

कृपया RBI परिपत्रक DPSS.CO.PD.No.629/02.01.014/2019-20 नुसार प्रलंबित मूळ रक्कम (असल्यास) आणि ₹${liveAccruedCompensationInr} विलंब भरपाई त्वरित खात्यात जमा करावी. 30 दिवसांत समाधानकारक उत्तर न मिळाल्यास प्रकरण RBI लोकपालांकडे (cms.rbi.org.in) सादर केले जाईल.

आपला/आपली विश्वासू,
${customer}`;
    return { subject, body };
  }

  const subject = `Principal Nodal Officer Escalation Notice — Docket ${docket} (Txn ${txnId}) & ₹${liveAccruedCompensationInr} Accrued TAT Compensation`;
  const body = `To,
The Principal Nodal Officer (PNO),
${bank}

Subject: ${subject}

Respected Sir/Madam,

I am escalating my unresolved written complaint originally submitted on ${filedDate} (Bank Docket / Reference No.: ${docket}). As of ${asOfDate}, ${elapsed} calendar day(s) have elapsed without satisfactory resolution or statutory compensation credit.

Transaction & Statutory TAT Summary:
- Channel: ${claim.type || "N/A"}
- Transaction ID / UTR: ${txnId}
- Transaction Date (T): ${txnDate}
- Debited Amount: ₹${amount}
- Principal Status: ${principalStatus}
- Prescribed RBI TAT Deadline: ${deadline}
- Calendar Days Late (as of ${asOfDate}): ${liveLateDays} day(s)
- Accrued Delay Compensation (₹100/day): ₹${liveAccruedCompensationInr}

Under RBI Circular ${circular} (DPSS.CO.PD.No.629/02.01.014/2019-20), auto-reversal and ₹100/day delay compensation are mandatory without requiring repeated customer follow-up. Kindly credit the pending principal (if unreversed) along with ₹${liveAccruedCompensationInr} accrued delay compensation immediately. Failing satisfactory resolution within the 30-day statutory window, I will escalate this complete record to the RBI Integrated Ombudsman (cms.rbi.org.in).

Sincerely,
${customer}`;

  return { subject, body };
}

export function buildOmbudsmanEscalationSummary(payload: CaseEscalationLetterPayload): {
  subject: string;
  body: string;
} {
  const {
    locale,
    claim,
    evaluation,
    bankComplaintDate,
    bankComplaintRef,
    daysElapsedSinceComplaint,
    bankReplyDate,
    bankReplySummary,
    bankReplyUnsatisfactory,
    liveLateDays,
    liveAccruedCompensationInr,
    asOfDate
  } = payload;

  const bank = claim.bank || "Bank / Payment System Provider";
  const txnId = claim.txnId || "N/A";
  const amount = claim.amount ?? 0;
  const txnDate = claim.date || "N/A";
  const deadline = evaluation.deadline || "N/A";
  const circular = evaluation.circular;
  const docket = bankComplaintRef?.trim() || "N/A";
  const filedDate = bankComplaintDate || "N/A";
  const elapsed = daysElapsedSinceComplaint ?? 0;
  const principalOwed = claim.reversed === "yes" ? 0 : amount;
  const totalRelief = principalOwed + liveAccruedCompensationInr;
  const customer = payload.customerName || "Account Holder";

  const eligibilityBasisEn = bankReplyUnsatisfactory
    ? `Unsatisfactory bank reply/closure on ${bankReplyDate || "recorded date"}: "${bankReplySummary || "Rejected without valid proof"}"`
    : `30-day bank waiting period elapsed (${elapsed} calendar days since written complaint dated ${filedDate} without resolution)`;

  if (locale === "hi") {
    const subject = `RBI एकीकृत लोकपाल शिकायत सारांश — ${bank} | Txn ${txnId} | कुल दावा ₹${totalRelief}`;
    const body = `सेवा में,
लोकपाल कार्यालय (Reserve Bank – Integrated Ombudsman Scheme, 2026),
पोर्टल: cms.rbi.org.in | हेल्पलाइन: 14448

विषय: ${subject}

1. प्रतिवादी बैंक एवं शिकायत संदर्भ:
- बैंक: ${bank}
- बैंक शिकायत दिनांक: ${filedDate} | डॉकेट संख्या: ${docket}
- पात्रता आधार: ${bankReplyUnsatisfactory ? `दिनांक ${bankReplyDate || "दर्ज तिथि"} को बैंक का असंतोषजनक उत्तर ("${bankReplySummary || "बिना प्रमाण अस्वीकृति"}")` : `लिखित शिकायत के ${elapsed} कैलेंडर दिन (30+ दिन) बाद भी समाधान नहीं`}

2. असफल लेनदेन एवं RBI TAT विवरण (${circular}):
- माध्यम: ${claim.type || "N/A"} | Txn ID/UTR: ${txnId}
- लेनदेन दिनांक: ${txnDate} | डेबिट राशि: ₹${amount}
- निर्धारित TAT अंतिम तिथि: ${deadline}
- दिनांक ${asOfDate} तक विलंब: ${liveLateDays} कैलेंडर दिन

3. अपेक्षित राहत (Relief Sought):
- शेष मूल राशि वापसी: ₹${principalOwed}
- संचित TAT विलंब मुआवज़ा (₹100/दिन × ${liveLateDays} दिन): ₹${liveAccruedCompensationInr}
- कुल अपेक्षित राशि: ₹${totalRelief}

मैं उपरोक्त सभी प्रमाणों सहित RB-IOS के अंतर्गत त्वरित हस्तक्षेप और राहत का अनुरोध करता/करती हूँ।

भवदीय,
${customer}`;
    return { subject, body };
  }

  if (locale === "mr") {
    const subject = `RBI एकात्मिक लोकपाल तक्रार सारांश — ${bank} | Txn ${txnId} | एकूण मागणी ₹${totalRelief}`;
    const body = `प्रति,
लोकपाल कार्यालय (Reserve Bank – Integrated Ombudsman Scheme, 2026),
पोर्टल: cms.rbi.org.in | हेल्पलाइन: 14448

विषय: ${subject}

1. बँक व पूर्व तक्रार तपशील:
- बँक: ${bank}
- बँक तक्रार दिनांक: ${filedDate} | डॉकेट क्रमांक: ${docket}
- पात्रता आधार: ${bankReplyUnsatisfactory ? `दिनांक ${bankReplyDate || "नोंदवलेली तारीख"} रोजी बँकेचे असमाधानकारक उत्तर ("${bankReplySummary || "पुराव्याशिवाय नकार"}")` : `लिखित तक्रारीनंतर ${elapsed} कॅलेंडर दिवस (30+ दिवस) उलटूनही तोडगा नाही`}

2. अयशस्वी व्यवहार व RBI TAT तपशील (${circular}):
- प्रकार: ${claim.type || "N/A"} | Txn ID/UTR: ${txnId}
- व्यवहार दिनांक: ${txnDate} | वजा रक्कम: ₹${amount}
- विहित TAT अंतिम मुदत: ${deadline}
- दिनांक ${asOfDate} पर्यंत विलंब: ${liveLateDays} कॅलेंडर दिवस

3. अपेक्षित दिलासा (Relief Sought):
- प्रलंबित मूळ रक्कम परतावा: ₹${principalOwed}
- संचित TAT विलंब भरपाई (₹100/दिवस × ${liveLateDays} दिवस): ₹${liveAccruedCompensationInr}
- एकूण मागणी: ₹${totalRelief}

कृपया RB-IOS अंतर्गत बँकेला योग्य निर्देश देऊन वरील रक्कम परत मिळवून द्यावी.

आपला/आपली विश्वासू,
${customer}`;
    return { subject, body };
  }

  const subject = `RBI Integrated Ombudsman Escalation Summary — ${bank} | Txn ${txnId} | Total Claim ₹${totalRelief}`;
  const body = `To,
The Office of the RBI Ombudsman (Reserve Bank – Integrated Ombudsman Scheme, 2026),
CMS Portal: https://cms.rbi.org.in | Helpline: 14448

Subject: ${subject}

1. Regulated Entity & Prior Complaint Record:
- Bank / PSP: ${bank}
- Written Bank Complaint Date: ${filedDate}
- Bank Complaint Docket / Reference No.: ${docket}
- Eligibility Basis: ${eligibilityBasisEn}

2. Failed Transaction & Statutory TAT Facts (${circular}):
- Payment Channel: ${claim.type || "N/A"}
- Transaction ID / UTR: ${txnId}
- Transaction Date (T): ${txnDate}
- Amount Debited: ₹${amount}
- Prescribed Calendar-Day TAT Deadline: ${deadline}
- Calendar Days Delayed (as of ${asOfDate}): ${liveLateDays} day(s)

3. Exact Relief & Statutory Compensation Claimed:
- Unreversed Principal Owed: ₹${principalOwed}
- Accrued Delay Compensation (₹100/day × ${liveLateDays} day(s)): ₹${liveAccruedCompensationInr}
- Total Monetary Relief Requested: ₹${totalRelief}

4. Attached Supporting Evidence:
- Failed transaction screenshot / bank account debit statement
- Copy of written bank complaint (${filedDate}, Docket: ${docket})
${bankReplyDate || bankReplySummary ? `- Copy of bank's response dated ${bankReplyDate || "stated date"}` : "- Proof of 30+ calendar days elapsed with no resolution"}

Respectfully submitted for adjudication under RB-IOS, 2026.

Sincerely,
${customer}`;

  return { subject, body };
}
