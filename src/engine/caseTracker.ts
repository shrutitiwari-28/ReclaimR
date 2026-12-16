import rulesData from "../data/rules.json" with { type: "json" };
import type { ClaimEvaluation, ClaimInput } from "./ruleEngine.ts";

export type CaseStage =
  | "DRAFT"
  | "SUBMITTED_TO_BANK"
  | "BANK_REPLIED"
  | "ESCALATED_NODAL"
  | "OMBUDSMAN_READY"
  | "OMBUDSMAN_FILED"
  | "RESOLVED";

export const CASE_STAGES: readonly CaseStage[] = [
  "DRAFT",
  "SUBMITTED_TO_BANK",
  "BANK_REPLIED",
  "ESCALATED_NODAL",
  "OMBUDSMAN_READY",
  "OMBUDSMAN_FILED",
  "RESOLVED"
] as const;

export interface CaseTimelineEvent {
  id: string;
  date: string;
  stage: CaseStage;
  label: string;
  details?: string;
}

export interface DisputeCase {
  caseId: string;
  title: string;
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
  stage: CaseStage;
  bankComplaintRef?: string;
  bankReplySummary?: string;
  bankReplyUnsatisfactory?: boolean;
  notes?: string;
  txnDate: string | null;
  tatDeadline: string | null;
  bankComplaintDate: string | null;
  bankResponseDueDate: string | null;
  bankReplyDate: string | null;
  ombudsmanFilingDeadline: string | null;
  timelineEvents: CaseTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export type CaseAlertCode =
  | "TAT_BREACHED"
  | "FOLLOW_UP_DUE"
  | "OMBUDSMAN_ELIGIBLE"
  | "DEADLINE_APPROACHING";

export interface CaseAlert {
  code: CaseAlertCode;
  severity: "info" | "warn" | "danger" | "success";
  title: string;
  detail: string;
  daysMetric?: number;
}

export interface LiveCaseAssessment {
  asOfDate: string;
  liveLateDays: number;
  liveAccruedCompensationInr: number;
  daysSinceBankComplaint: number | null;
  daysUntilBankResponseDue: number | null;
  daysUntilOmbudsmanDeadline: number | null;
  ombudsmanEligible: boolean;
  ombudsmanEligibilityReason: string | null;
  alerts: CaseAlert[];
}

export interface ChecklistItem {
  id: string;
  label: string;
  detail: string;
  completed: boolean;
}

export interface EscalationChecklistGroup {
  stageKey: "STAGE_A_NODAL" | "STAGE_B_OMBUDSMAN";
  title: string;
  subtitle: string;
  items: ChecklistItem[];
}

const MS_PER_DAY = 86_400_000;
const BANK_RESPONSE_DAYS = rulesData.bankResponseDays; // 30 calendar days under RB-IOS
const OMBUDSMAN_ONE_YEAR_DAYS = 365;
const DEADLINE_WARNING_WINDOW_DAYS = 30;

export function toUtcDayMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addCalendarDays(isoDate: string, days: number): string {
  const dt = new Date(toUtcDayMs(isoDate) + days * MS_PER_DAY);
  return dt.toISOString().slice(0, 10);
}

export function diffCalendarDays(laterIso: string, earlierIso: string): number {
  return Math.floor((toUtcDayMs(laterIso) - toUtcDayMs(earlierIso)) / MS_PER_DAY);
}

export function addOneYearCalendar(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y + 1, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildCaseTitle(claim: ClaimInput): string {
  const bank = claim.bank?.trim() || "Bank";
  const amount = typeof claim.amount === "number" ? `₹${claim.amount.toLocaleString("en-IN")}` : "₹0";
  const date = claim.date || "Undated";
  return `${bank} · ${amount} · ${date}`;
}

export function computeOmbudsmanFilingDeadline(
  bankResponseDueDate: string | null,
  bankReplyDate: string | null
): string | null {
  const anchor = bankReplyDate || bankResponseDueDate;
  if (!anchor) return null;
  return addOneYearCalendar(anchor);
}

export function createDisputeCase(
  claim: ClaimInput,
  evaluation: ClaimEvaluation,
  options?: {
    caseId?: string;
    asOfDate?: string;
    notes?: string;
  }
): DisputeCase {
  const nowIso = options?.asOfDate ?? todayIsoDate();
  const caseId =
    options?.caseId ||
    (claim.txnId?.trim() ? `case_${claim.txnId.trim()}` : `case_${Date.now()}`);

  const timelineEvents: CaseTimelineEvent[] = [];
  if (claim.date) {
    timelineEvents.push({
      id: `evt_txn_${claim.date}`,
      date: claim.date,
      stage: "DRAFT",
      label: "Failed transaction occurred",
      details: `${claim.type ?? "Payment"} debit of ₹${claim.amount ?? 0} (${claim.bank ?? "Bank"})`
    });
  }
  timelineEvents.push({
    id: `evt_created_${Date.now()}`,
    date: nowIso,
    stage: "DRAFT",
    label: "Case saved to Dispute Tracker",
    details: evaluation.deadline
      ? `RBI TAT deadline: ${evaluation.deadline} (${evaluation.circular})`
      : `Initial status: ${evaluation.status}`
  });

  return {
    caseId,
    title: buildCaseTitle(claim),
    claim: { ...claim },
    evaluation: { ...evaluation },
    stage: "DRAFT",
    notes: options?.notes ?? "",
    txnDate: claim.date ?? null,
    tatDeadline: evaluation.deadline ?? null,
    bankComplaintDate: null,
    bankResponseDueDate: null,
    bankReplyDate: null,
    ombudsmanFilingDeadline: null,
    timelineEvents,
    createdAt: nowIso,
    updatedAt: nowIso
  };
}

export function recordBankSubmission(
  disputeCase: DisputeCase,
  complaintDate: string,
  complaintRef: string,
  notes?: string
): DisputeCase {
  const bankResponseDueDate = addCalendarDays(complaintDate, BANK_RESPONSE_DAYS);
  const ombudsmanFilingDeadline = computeOmbudsmanFilingDeadline(
    bankResponseDueDate,
    disputeCase.bankReplyDate
  );

  const event: CaseTimelineEvent = {
    id: `evt_submit_${Date.now()}`,
    date: complaintDate,
    stage: "SUBMITTED_TO_BANK",
    label: "Written complaint submitted to bank",
    details: [
      complaintRef ? `Ref/Docket: ${complaintRef}` : null,
      `30-day bank response due: ${bankResponseDueDate}`,
      notes?.trim() || null
    ]
      .filter(Boolean)
      .join(" · ")
  };

  return {
    ...disputeCase,
    stage: "SUBMITTED_TO_BANK",
    bankComplaintRef: complaintRef.trim() || disputeCase.bankComplaintRef,
    bankComplaintDate: complaintDate,
    bankResponseDueDate,
    ombudsmanFilingDeadline,
    notes: notes?.trim() ? notes.trim() : disputeCase.notes,
    timelineEvents: [...disputeCase.timelineEvents, event],
    updatedAt: complaintDate
  };
}

export function recordBankReply(
  disputeCase: DisputeCase,
  replyDate: string,
  replySummary: string,
  unsatisfactory = true
): DisputeCase {
  const nextStage: CaseStage = unsatisfactory ? "OMBUDSMAN_READY" : "BANK_REPLIED";
  const ombudsmanFilingDeadline = computeOmbudsmanFilingDeadline(
    disputeCase.bankResponseDueDate,
    replyDate
  );

  const event: CaseTimelineEvent = {
    id: `evt_reply_${Date.now()}`,
    date: replyDate,
    stage: nextStage,
    label: unsatisfactory
      ? "Bank rejected / closed complaint unsatisfactorily"
      : "Bank response recorded",
    details: replySummary.trim() || undefined
  };

  return {
    ...disputeCase,
    stage: nextStage,
    bankReplyDate: replyDate,
    bankReplySummary: replySummary.trim(),
    bankReplyUnsatisfactory: unsatisfactory,
    ombudsmanFilingDeadline,
    timelineEvents: [...disputeCase.timelineEvents, event],
    updatedAt: replyDate
  };
}

export function advanceCaseStage(
  disputeCase: DisputeCase,
  nextStage: CaseStage,
  eventDate: string,
  note?: string
): DisputeCase {
  const stageLabels: Record<CaseStage, string> = {
    DRAFT: "Moved back to Draft",
    SUBMITTED_TO_BANK: "Complaint submitted to bank",
    BANK_REPLIED: "Bank reply logged",
    ESCALATED_NODAL: "Escalated to Principal Nodal Officer (PNO)",
    OMBUDSMAN_READY: "Ready for RBI Integrated Ombudsman filing",
    OMBUDSMAN_FILED: "Filed on RBI CMS Portal (cms.rbi.org.in)",
    RESOLVED: "Case marked Resolved"
  };

  const event: CaseTimelineEvent = {
    id: `evt_stage_${Date.now()}`,
    date: eventDate,
    stage: nextStage,
    label: stageLabels[nextStage],
    details: note?.trim() || undefined
  };

  return {
    ...disputeCase,
    stage: nextStage,
    notes: note?.trim() ? note.trim() : disputeCase.notes,
    timelineEvents: [...disputeCase.timelineEvents, event],
    updatedAt: eventDate
  };
}

/**
 * Deterministic live deadline, accrued compensation, and escalation evaluator.
 */
export function evaluateCaseStatus(
  disputeCase: DisputeCase,
  asOfDate?: string
): LiveCaseAssessment {
  const today = asOfDate ?? todayIsoDate();
  const alerts: CaseAlert[] = [];

  // 1. Live accrued ₹100/day delay compensation from tatDeadline up to today or reversalDate
  const isCoveredForCompensation =
    disputeCase.evaluation.status !== "NOT_ELIGIBLE" &&
    disputeCase.evaluation.status !== "OUT_OF_SCOPE_FRAUD" &&
    disputeCase.evaluation.status !== "INSUFFICIENT_EVIDENCE";

  const endDateForComp =
    disputeCase.claim.reversed === "yes" && disputeCase.claim.reversalDate
      ? disputeCase.claim.reversalDate
      : today;

  const liveLateDays =
    isCoveredForCompensation && disputeCase.tatDeadline
      ? Math.max(0, diffCalendarDays(endDateForComp, disputeCase.tatDeadline))
      : 0;

  const liveAccruedCompensationInr = liveLateDays * rulesData.compensationPerDayInr;

  if (
    disputeCase.stage !== "RESOLVED" &&
    isCoveredForCompensation &&
    disputeCase.tatDeadline &&
    liveLateDays > 0 &&
    !disputeCase.claim.compensationCredited
  ) {
    alerts.push({
      code: "TAT_BREACHED",
      severity: "danger",
      title: `TAT Breached — ₹${liveAccruedCompensationInr.toLocaleString("en-IN")} accrued`,
      detail: `${liveLateDays} calendar day(s) past RBI deadline (${disputeCase.tatDeadline}) at ₹${rulesData.compensationPerDayInr}/day under ${rulesData.circular}.`,
      daysMetric: liveLateDays
    });
  }

  // 2. Bank 30-day waiting window & 7/15-day follow-up alerts
  const daysSinceBankComplaint = disputeCase.bankComplaintDate
    ? diffCalendarDays(today, disputeCase.bankComplaintDate)
    : null;

  const daysUntilBankResponseDue = disputeCase.bankResponseDueDate
    ? diffCalendarDays(disputeCase.bankResponseDueDate, today)
    : null;

  const hasBankReply = Boolean(disputeCase.bankReplyDate || disputeCase.bankReplySummary);

  if (
    disputeCase.stage !== "RESOLVED" &&
    disputeCase.bankComplaintDate &&
    !hasBankReply &&
    daysSinceBankComplaint !== null &&
    daysSinceBankComplaint >= 7 &&
    daysSinceBankComplaint < BANK_RESPONSE_DAYS
  ) {
    const milestone = daysSinceBankComplaint >= 15 ? 15 : 7;
    alerts.push({
      code: "FOLLOW_UP_DUE",
      severity: "warn",
      title: `Day-${milestone} Follow-Up Due (${daysSinceBankComplaint} days elapsed)`,
      detail: `No bank reply recorded since ${disputeCase.bankComplaintDate}. Send a Nodal Officer follow-up notice referencing docket ${disputeCase.bankComplaintRef || "N/A"}.`,
      daysMetric: daysSinceBankComplaint
    });
  }

  // 3. Ombudsman eligibility (30 calendar days without resolution OR unsatisfactory bank reply)
  const thirtyDaysElapsed =
    daysSinceBankComplaint !== null && daysSinceBankComplaint >= BANK_RESPONSE_DAYS;
  const rejectedUnsatisfactorily = Boolean(disputeCase.bankReplyUnsatisfactory);

  let ombudsmanEligible = false;
  let ombudsmanEligibilityReason: string | null = null;

  if (disputeCase.stage !== "RESOLVED") {
    if (rejectedUnsatisfactorily) {
      ombudsmanEligible = true;
      ombudsmanEligibilityReason = `Bank rejected or closed the complaint unsatisfactorily${disputeCase.bankReplyDate ? ` on ${disputeCase.bankReplyDate}` : ""} — immediate escalation to RBI Ombudsman unlocked.`;
    } else if (thirtyDaysElapsed && disputeCase.bankComplaintDate) {
      ombudsmanEligible = true;
      ombudsmanEligibilityReason = `${daysSinceBankComplaint} calendar days elapsed since written bank complaint (${disputeCase.bankComplaintDate}) without resolution — 30-day waiting period under ${rulesData.ombudsmanScheme} satisfied.`;
    }
  }

  if (ombudsmanEligible && disputeCase.stage !== "OMBUDSMAN_FILED") {
    alerts.push({
      code: "OMBUDSMAN_ELIGIBLE",
      severity: "success",
      title: "RBI Ombudsman Escalation Unlocked",
      detail: ombudsmanEligibilityReason ?? "Eligible to file on cms.rbi.org.in.",
      daysMetric: daysSinceBankComplaint ?? undefined
    });
  }

  // 4. Ombudsman filing deadline approaching (within 30 days of 1-year expiry)
  const effectiveOmbudsmanDeadline =
    disputeCase.ombudsmanFilingDeadline ??
    computeOmbudsmanFilingDeadline(disputeCase.bankResponseDueDate, disputeCase.bankReplyDate);

  const daysUntilOmbudsmanDeadline = effectiveOmbudsmanDeadline
    ? diffCalendarDays(effectiveOmbudsmanDeadline, today)
    : null;

  if (
    disputeCase.stage !== "RESOLVED" &&
    disputeCase.stage !== "OMBUDSMAN_FILED" &&
    effectiveOmbudsmanDeadline &&
    daysUntilOmbudsmanDeadline !== null &&
    daysUntilOmbudsmanDeadline <= DEADLINE_WARNING_WINDOW_DAYS
  ) {
    alerts.push({
      code: "DEADLINE_APPROACHING",
      severity: "danger",
      title:
        daysUntilOmbudsmanDeadline >= 0
          ? `Ombudsman Window Expiring in ${daysUntilOmbudsmanDeadline} Day(s)`
          : "Ombudsman Filing Window Expired",
      detail: `Statutory 1-year filing deadline (${effectiveOmbudsmanDeadline}) under ${rulesData.ombudsmanScheme} is ${daysUntilOmbudsmanDeadline >= 0 ? "approaching" : "past due"}. File immediately on cms.rbi.org.in.`,
      daysMetric: daysUntilOmbudsmanDeadline
    });
  }

  return {
    asOfDate: today,
    liveLateDays,
    liveAccruedCompensationInr,
    daysSinceBankComplaint,
    daysUntilBankResponseDue,
    daysUntilOmbudsmanDeadline,
    ombudsmanEligible,
    ombudsmanEligibilityReason,
    alerts
  };
}

/**
 * Structured step-by-step guided checklists for Stage A (Bank -> PNO) and Stage B (RBI CMS Portal).
 */
export function getEscalationChecklists(
  disputeCase: DisputeCase,
  live: LiveCaseAssessment
): EscalationChecklistGroup[] {
  const stageIndex = CASE_STAGES.indexOf(disputeCase.stage);

  return [
    {
      stageKey: "STAGE_A_NODAL",
      title: "Stage A: Bank Branch / Customer Care → Principal Nodal Officer (PNO)",
      subtitle: "Establish a timestamped written record and trigger the 30-day statutory clock.",
      items: [
        {
          id: "a_txn_proof",
          label: "Confirm UTR / RRN, debit date, and failed credit evidence",
          detail: `Txn ID: ${disputeCase.claim.txnId || "Add UTR/RRN"} · Amount: ₹${disputeCase.claim.amount ?? 0}`,
          completed: Boolean(disputeCase.claim.date && disputeCase.claim.amount)
        },
        {
          id: "a_bank_complaint",
          label: "File written complaint with Bank Grievance Cell & log docket number",
          detail: disputeCase.bankComplaintDate
            ? `Filed on ${disputeCase.bankComplaintDate} (Ref: ${disputeCase.bankComplaintRef || "Recorded"})`
            : "Required before RBI Ombudsman escalation under RB-IOS.",
          completed: Boolean(disputeCase.bankComplaintDate)
        },
        {
          id: "a_nodal_followup",
          label: "Escalate to Principal Nodal Officer (PNO) if unresolved after Day 7 / Day 15",
          detail: `Cite ${rulesData.circular} and accrued ₹${live.liveAccruedCompensationInr} compensation (${live.liveLateDays} late day(s)).`,
          completed: stageIndex >= CASE_STAGES.indexOf("ESCALATED_NODAL")
        }
      ]
    },
    {
      stageKey: "STAGE_B_OMBUDSMAN",
      title: "Stage B: RBI CMS Portal (cms.rbi.org.in) Integrated Ombudsman Filing",
      subtitle: `Available after 30 calendar days with no bank reply, or immediately upon unsatisfactory bank rejection (${rulesData.ombudsmanScheme}).`,
      items: [
        {
          id: "b_eligibility",
          label: "Verify 30-day wait or unsatisfactory bank closure",
          detail:
            live.ombudsmanEligibilityReason ??
            (disputeCase.bankResponseDueDate
              ? `30-day waiting period completes on ${disputeCase.bankResponseDueDate}.`
              : "Log your written bank complaint date first to start the 30-day clock."),
          completed: live.ombudsmanEligible || stageIndex >= CASE_STAGES.indexOf("OMBUDSMAN_READY")
        },
        {
          id: "b_docs",
          label: "Attach bank statement/debit SMS, written complaint copy, and bank reply (if any)",
          detail: `Include docket ${disputeCase.bankComplaintRef || "reference"} and proof of TAT deadline (${disputeCase.tatDeadline || "N/A"}).`,
          completed: Boolean(disputeCase.bankComplaintRef)
        },
        {
          id: "b_comp_calc",
          label: "Enter exact principal owed and accrued ₹100/day delay compensation on cms.rbi.org.in",
          detail: `Accrued delay compensation as of ${live.asOfDate}: ₹${live.liveAccruedCompensationInr} (${live.liveLateDays} calendar day(s)).`,
          completed: stageIndex >= CASE_STAGES.indexOf("OMBUDSMAN_FILED")
        }
      ]
    }
  ];
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

function buildIcsEvent(uid: string, dateIso: string, summary: string, description: string): string {
  const start = toIcsDate(dateIso);
  const end = toIcsDate(addCalendarDays(dateIso, 1));
  const dtStamp = `${toIcsDate(todayIsoDate())}T090000Z`;
  return [
    "BEGIN:VEVENT",
    `UID:${uid}@reclaimr.local`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    "END:VEVENT"
  ].join("\r\n");
}

/**
 * Generates an RFC 5545 .ics calendar file with all statutory dispute deadlines
 * so users get native phone/desktop reminders offline with zero backend cron jobs.
 */
export function generateCaseCalendarIcs(disputeCase: DisputeCase): string {
  const events: string[] = [];
  const baseLabel = `${disputeCase.title} (${disputeCase.claim.txnId || disputeCase.caseId})`;

  if (disputeCase.tatDeadline) {
    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-tat`,
        disputeCase.tatDeadline,
        `ReclaimR: RBI TAT Reversal Deadline — ${disputeCase.claim.bank || "Bank"}`,
        `Auto-reversal deadline under ${rulesData.circular} for ${baseLabel}. Delay beyond this date accrues ₹${rulesData.compensationPerDayInr}/day.`
      )
    );
  }

  if (disputeCase.bankComplaintDate) {
    const day7 = addCalendarDays(disputeCase.bankComplaintDate, 7);
    const day15 = addCalendarDays(disputeCase.bankComplaintDate, 15);

    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-followup-7`,
        day7,
        `ReclaimR: Day-7 Bank Follow-Up — ${disputeCase.claim.bank || "Bank"}`,
        `7 calendar days since written complaint (${disputeCase.bankComplaintDate}, Ref: ${disputeCase.bankComplaintRef || "N/A"}) for ${baseLabel}.`
      )
    );

    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-followup-15`,
        day15,
        `ReclaimR: Day-15 Nodal Officer Escalation Check — ${disputeCase.claim.bank || "Bank"}`,
        `15 calendar days elapsed since complaint (${disputeCase.bankComplaintDate}) for ${baseLabel}. Escalate to Principal Nodal Officer if unresolved.`
      )
    );
  }

  if (disputeCase.bankResponseDueDate) {
    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-ombudsman-unlock`,
        disputeCase.bankResponseDueDate,
        `ReclaimR: 30-Day Bank Due Date / RBI Ombudsman Unlock — ${disputeCase.claim.bank || "Bank"}`,
        `30-day bank response window ends for ${baseLabel}. If unresolved, file on cms.rbi.org.in under ${rulesData.ombudsmanScheme}.`
      )
    );
  }

  const ombudsmanDeadline =
    disputeCase.ombudsmanFilingDeadline ??
    computeOmbudsmanFilingDeadline(disputeCase.bankResponseDueDate, disputeCase.bankReplyDate);

  if (ombudsmanDeadline) {
    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-ombudsman-deadline`,
        ombudsmanDeadline,
        `ReclaimR: Final RBI Ombudsman Filing Deadline — ${disputeCase.claim.bank || "Bank"}`,
        `1-year statutory filing window under ${rulesData.ombudsmanScheme} closes on ${ombudsmanDeadline} for ${baseLabel}.`
      )
    );
  }

  // Fallback reminder if no deadlines exist yet
  if (events.length === 0) {
    events.push(
      buildIcsEvent(
        `${disputeCase.caseId}-review`,
        disputeCase.updatedAt || todayIsoDate(),
        `ReclaimR: Review Dispute Case — ${disputeCase.title}`,
        `Log your transaction date and bank complaint date in ReclaimR to track RBI TAT and Ombudsman deadlines.`
      )
    );
  }

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ReclaimR//RBI TAT Case Tracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events,
    "END:VCALENDAR",
    ""
  ].join("\r\n");
}

export const CASE_TRACKER_CONSTANTS = {
  BANK_RESPONSE_DAYS,
  OMBUDSMAN_ONE_YEAR_DAYS,
  DEADLINE_WARNING_WINDOW_DAYS
} as const;
