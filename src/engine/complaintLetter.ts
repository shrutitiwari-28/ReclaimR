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
  const txnId = claim.txnId?.trim() || "N/A";
  const amountDisplay =
    typeof claim.amount === "number" ? `₹${claim.amount}` : "N/A";
  const date = claim.date || "N/A";
  const deadline = evaluation.deadline || "N/A";
  const lateDays = evaluation.lateDays;
  const compensation = evaluation.compensationInr;
  const bank = claim.bank?.trim() || "Bank / Payment System Provider";
  const circular = evaluation.circular;
  const customer = payload.customerName || "Account Holder";
  const needsBankVerification =
    evaluation.outcome === "MANUAL_REVIEW_REQUIRED" ||
    evaluation.eligibleRecipient === "BENEFICIARY" ||
    evaluation.eligibleRecipient === "DETERMINED_BY_SUBTYPE_OR_MANUAL_REVIEW" ||
    evaluation.missingFields.length > 0;

  if (locale === "hi") {
    const reversalInfo =
      claim.reversed === "yes"
        ? `मूल राशि वापस की गई (${claim.reversalDate || "तिथि अपुष्ट"})`
        : claim.reversed === "no"
          ? "मूल राशि अभी तक वापस नहीं हुई है"
          : "वापसी स्थिति अपुष्ट / बैंक स्टेटमेंट की प्रतीक्षा है";

    const levelLine =
      level === "L1_NODAL"
        ? `सेवा में,\nनोडल अधिकारी / शिकायत निवारण प्रकोष्ठ,\n${bank}`
        : `सेवा में,\nलोकपाल (RBI Integrated Ombudsman Scheme, 2026),\ncms.rbi.org.in | हेल्पलाइन: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `असफल लेनदेन (${txnId}) की जांच, ऑडिट-लॉग सत्यापन व TAT नियम प्रयोज्यता हेतु अनुरोध (${circular})`
        : `लोकपाल शिकायत मसौदा (पूर्व बैंक शिकायत के 30 दिन पश्चात / असंतोषजनक उत्तर के अधीन) — लेनदेन ${txnId} (${circular})`;

    const verificationNote = needsBankVerification
      ? "कृपया बैंक/NPCI ऑडिट लॉग के आधार पर पात्र प्राप्तकर्ता (प्रेषक बनाम लाभार्थी), उप-खंड प्रयोज्यता और शेष तथ्यों का सत्यापन करें।"
      : "कृपया बैंक/NPCI ऑडिट लॉग के आधार पर वास्तविक रिवर्सल समय और परिपत्र की प्रयोज्यता की पुष्टि करें।";

    const ombudsmanBlock =
      level === "L2_OMBUDSMAN"
        ? "नोट (RB-IOS पूर्व-शर्त): यह लोकपाल शिकायत मसौदा केवल तभी लागू है जब बैंक/PSP को लिखित शिकायत दिए हुए 30 दिन पूर्ण हो चुके हों या असंतोषजनक उत्तर प्राप्त हुआ हो (कृपया पूर्व शिकायत का प्रमाण संलग्न करें)।\n\n"
        : "";

    const body = `${levelLine}

विषय: ${subject}

मान्यवर/महोदया,

मैं अपने असफल भुगतान लेनदेन (Txn ID: ${txnId}, राशि: ${amountDisplay}, दिनांक: ${date}, माध्यम: ${claim.type || "N/A"}) की जांच और ऑडिट-लॉग सत्यापन हेतु यह अनुरोध प्रस्तुत कर रहा/रही हूँ।

सद्यस्थिति: ${reversalInfo}। भारतीय रिज़र्व बैंक के परिपत्र (${circular}) के संदर्भ में संदर्भ TAT तिथि ${deadline} है और दर्ज विवरण के अनुसार संभावित विलंब ${lateDays} दिन (संभावित अनुमान ₹${compensation}, ₹100/दिन की दर से — केवल प्रारंभिक अनुमान, बैंक/NPCI सत्यापन के अधीन) दर्शाता है। ${verificationNote}

${ombudsmanBlock}कृपया लेनदेन के निपटान/रिवर्सल लॉग की जांच करें, मूल राशि की स्थिति स्पष्ट करें, और यदि उपरोक्त RBI परिपत्र के अंतर्गत कोई वैधानिक मुआवज़ा लागू होता है तो उसकी लिखित पुष्टि एवं निपटान करें।

भवदीय,
${customer}`;

    return { subject, body };
  }

  if (locale === "mr") {
    const reversalInfo =
      claim.reversed === "yes"
        ? `मूळ रक्कम परत केली (${claim.reversalDate || "तारीख अपुष्ट"})`
        : claim.reversed === "no"
          ? "मूळ रक्कम अद्याप परत आलेली नाही"
          : "परतफेड स्थिती अपुष्ट / बँक स्टेटमेंटची प्रतीक्षा आहे";

    const levelLine =
      level === "L1_NODAL"
        ? `प्रति,\nनोडल अधिकारी / तक्रार निवारण कक्ष,\n${bank}`
        : `प्रति,\nलोकपाल (RBI Integrated Ombudsman Scheme, 2026),\ncms.rbi.org.in | हेल्पलाइन: 14448`;

    const subject =
      level === "L1_NODAL"
        ? `अयशस्वी व्यवहार (${txnId}) चौकशी, ऑडिट-लॉग पडताळणी व TAT नियम लागू होण्याबाबत विनंती (${circular})`
        : `लोकपाल तक्रार मसुदा (बँक तक्रारीनंतर 30 दिवस पूर्ण किंवा असमाधानकारक उत्तराच्या अधीन) — व्यवहार ${txnId} (${circular})`;

    const verificationNote = needsBankVerification
      ? "कृपया बँक/NPCI ऑडिट लॉगच्या आधारे पात्र लाभार्थी (प्रेषक विरुद्ध लाभार्थी), उप-कलम लागू होण्याची स्थिती आणि अपूर्ण तपशिलांची पडताळणी करावी."
      : "कृपया बँक/NPCI ऑडिट लॉगच्या आधारे प्रत्यक्ष रिव्हर्सल वेळ आणि परिपत्रक लागू होण्याची स्थिती तपासावी.";

    const ombudsmanBlock =
      level === "L2_OMBUDSMAN"
        ? "टीप (RB-IOS पूर्वअट): हा लोकपाल तक्रार मसुदा केवळ बँक/PSP कडे लेखी तक्रार नोंदवून 30 दिवस पूर्ण झाल्यानंतर किंवा असमाधानकारक उत्तर मिळाल्यासच लागू आहे (कृपया मागील तक्रारीचा पुरावा जोडावा).\n\n"
        : "";

    const body = `${levelLine}

विषय: ${subject}

महोदय/महोदया,

माझ्या अयशस्वी पेमेंट व्यवहाराची (Txn ID: ${txnId}, रक्कम: ${amountDisplay}, दिनांक: ${date}, प्रकार: ${claim.type || "N/A"}) चौकशी व ऑडिट-लॉग पडताळणी करण्यासाठी ही विनंती सादर करत आहे.

सद्यस्थिती: ${reversalInfo}. रिझर्व्ह बँकेच्या परिपत्रकाच्या (${circular}) संदर्भात विहित TAT संदर्भ मुदत ${deadline} होती व नोंदवलेल्या तपशिलानुसार संभाव्य विलंब ${lateDays} दिवस (संभाव्य अंदाज ₹${compensation}, ₹100/दिवस दराने — केवळ प्राथमिक अंदाज, बँक/NPCI पडताळणीच्या अधीन) दर्शवितो. ${verificationNote}

${ombudsmanBlock}कृपया व्यवहाराच्या सेटलमेंट/रिव्हर्सल लॉगची तपासणी करून मूळ रकमेची स्थिती कळवावी आणि वरील RBI परिपत्रकानुसार कोणतीही वैधानिक भरपाई लागू असल्यास त्याबाबत लेखी पुष्टी व कार्यवाही करावी.

आपला/आपली विश्वासू,
${customer}`;

    return { subject, body };
  }

  const reversalInfo =
    claim.reversed === "yes"
      ? `Principal reported reversed on ${claim.reversalDate || "unconfirmed date"}`
      : claim.reversed === "no"
        ? "Principal not yet reversed"
        : "Reversal status unconfirmed / awaiting bank statement";

  const headerBlock =
    level === "L1_NODAL"
      ? `To,\nThe Nodal Officer / Grievance Redressal Cell,\n${bank}`
      : `To,\nThe Office of the Ombudsman (RB-IOS, 2026),\ncms.rbi.org.in | Toll-Free: 14448`;

  const subject =
    level === "L1_NODAL"
      ? `Request for Investigation, Audit-Log Verification & TAT Applicability Review — Txn ${txnId} (${circular})`
      : `Ombudsman Escalation Draft (Subject to 30-Day Bank Grievance Prerequisite) — Txn ${txnId} (${circular})`;

  const verificationClause = needsBankVerification
    ? "As recipient eligibility, sub-clause applicability, or transaction facts require confirmation, kindly verify the settlement and switch/NPCI audit logs and clarify whether the originator or beneficiary treatment applies under the circular."
    : "Kindly verify the settlement and switch/NPCI audit logs to confirm the actual reversal timestamp and statutory applicability under the circular.";

  const ombudsmanBlock =
    level === "L2_OMBUDSMAN"
      ? "Prerequisite Note (RB-IOS, 2026): Escalation to the RBI Ombudsman is not automatic. Submit this draft only after filing a written complaint with the bank/PSP (with proof attached) and after 30 days have elapsed without resolution or upon receiving an unsatisfactory reply.\n\n"
      : "";

  const body = `${headerBlock}

Subject: ${subject}

Respected Sir/Madam,

I request an investigation and audit-log verification regarding a failed digital payment transaction where my account appears to have been debited:
- Channel: ${claim.type || "N/A"}
- Transaction ID / UTR: ${txnId}
- Transaction Date (T): ${date}
- Amount: ${amountDisplay}
- Reversal Status: ${reversalInfo}

With reference to RBI Circular ${circular} (calendar-day TAT framework), the reference TAT date based on entered details is ${deadline}, indicating ${lateDays} day(s) elapsed beyond TAT (preliminary conditional estimate: ₹${compensation} at ₹100/day, subject to bank/NPCI log verification and statutory applicability). ${verificationClause}

${ombudsmanBlock}Kindly share the verified settlement/reversal log status, confirm reversal of the principal amount if still pending, and confirm in writing whether statutory delayed-reversal compensation applies under RBI Circular DPSS.CO.PD.No.629/02.01.014/2019-20.

Sincerely,
${customer}`;

  return { subject, body };
}
