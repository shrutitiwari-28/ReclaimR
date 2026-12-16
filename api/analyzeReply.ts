import type { ClaimEvaluation, ClaimInput } from "../src/engine/ruleEngine.ts";
import type { BankReasonCategory, BankReplyAnalysis } from "../src/engine/disputeCopilot.ts";
import type { LocaleCode } from "../src/engine/complaintLetter.ts";

export const config = {
  runtime: "edge"
};

const ALLOWED_CATEGORIES: readonly BankReasonCategory[] = [
  "Claimed Beneficiary Credited",
  "Blamed Customer/Merchant",
  "Cited Internal TAT",
  "Generic Closure Without Reason",
  "Out of Scope / Fraud Allegation",
  "Other"
] as const;

const LANGUAGE_NAMES: Record<LocaleCode, string> = {
  en: "English",
  hi: "Hindi (Devanagari script)",
  mr: "Marathi (Devanagari script)"
};

export interface AnalyzeReplyRequest {
  replyText?: string;
  imageBase64?: string;
  mimeType?: string;
  locale?: LocaleCode;
  claim: ClaimInput;
  evaluation: ClaimEvaluation;
}

export interface AnalyzeReplyApiResponse {
  analysis: BankReplyAnalysis | null;
  fallbackToLocal: boolean;
  error?: string;
}

function normalizeCategory(raw: unknown): BankReasonCategory {
  if (typeof raw === "string") {
    const exact = ALLOWED_CATEGORIES.find(
      (cat) => cat.toLowerCase() === raw.trim().toLowerCase()
    );
    if (exact) return exact;
  }
  return "Other";
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

function buildPrompt(reqBody: AnalyzeReplyRequest): string {
  const locale: LocaleCode =
    reqBody.locale === "hi" || reqBody.locale === "mr" ? reqBody.locale : "en";
  const targetLanguage = LANGUAGE_NAMES[locale];

  return `You are a Bank Reply Intelligence extractor for ReclaimR (India failed-payment dispute assistant).
Analyze the bank's rejection email, SMS, letter text, and/or attached screenshot alongside the user's verified claim facts and deterministic RBI TAT evaluation.

CRITICAL RULES:
- Do NOT invent new laws or override the deterministic RBI TAT evaluation provided below.
- Only extract what the bank actually claimed, decode banking jargon into plain ${targetLanguage}, identify concrete factual/policy weaknesses against the user's verified facts and RBI Circular DPSS.CO.PD.No.629/02.01.014/2019-20, and list specific documentary proof the bank failed to attach.
- Write "jargonDecoded" in clear, plain ${targetLanguage}.

USER VERIFIED CLAIM FACTS:
${JSON.stringify(reqBody.claim)}

DETERMINISTIC PHASE 1 RBI TAT EVALUATION:
${JSON.stringify(reqBody.evaluation)}

BANK REPLY TEXT (may be empty if only screenshot provided):
${reqBody.replyText?.trim() || "(No text pasted; inspect attached image)"}

Return ONLY valid JSON matching this exact schema:
{
  "bankReasonCategory": "Claimed Beneficiary Credited" | "Blamed Customer/Merchant" | "Cited Internal TAT" | "Generic Closure Without Reason" | "Out of Scope / Fraud Allegation" | "Other",
  "bankClaimedFacts": ["string"],
  "jargonDecoded": "string in ${targetLanguage}",
  "weaknessesAndContradictions": ["string"],
  "missingBankProof": ["string"],
  "quotedRejectionExcerpt": "short verbatim quote of the bank's core rejection statement"
}`;
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    bankReasonCategory: {
      type: "STRING",
      enum: [
        "Claimed Beneficiary Credited",
        "Blamed Customer/Merchant",
        "Cited Internal TAT",
        "Generic Closure Without Reason",
        "Out of Scope / Fraud Allegation",
        "Other"
      ]
    },
    bankClaimedFacts: {
      type: "ARRAY",
      items: { type: "STRING" }
    },
    jargonDecoded: {
      type: "STRING"
    },
    weaknessesAndContradictions: {
      type: "ARRAY",
      items: { type: "STRING" }
    },
    missingBankProof: {
      type: "ARRAY",
      items: { type: "STRING" }
    },
    quotedRejectionExcerpt: {
      type: "STRING"
    }
  },
  required: [
    "bankReasonCategory",
    "bankClaimedFacts",
    "jargonDecoded",
    "weaknessesAndContradictions",
    "missingBankProof",
    "quotedRejectionExcerpt"
  ]
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const body = (await req.json()) as AnalyzeReplyRequest;
    const replyText = body?.replyText?.trim() ?? "";
    const imageBase64 = body?.imageBase64;
    const mimeType = body?.mimeType || "image/png";

    if (!replyText && !imageBase64) {
      return new Response(
        JSON.stringify({
          analysis: null,
          fallbackToLocal: true,
          error: "Provide bank reply text or a screenshot to analyze."
        } satisfies AnalyzeReplyApiResponse),
        {
          status: 400,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
        }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          analysis: null,
          fallbackToLocal: true
        } satisfies AnalyzeReplyApiResponse),
        {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
        }
      );
    }

    const parts: Array<
      { text: string } | { inline_data: { mime_type: string; data: string } }
    > = [{ text: buildPrompt(body) }];

    if (imageBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: imageBase64
        }
      });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0
          }
        })
      }
    );

    if (!res.ok) {
      return new Response(
        JSON.stringify({
          analysis: null,
          fallbackToLocal: true
        } satisfies AnalyzeReplyApiResponse),
        {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
        }
      );
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(rawText);

    const analysis: BankReplyAnalysis = {
      bankReasonCategory: normalizeCategory(parsed.bankReasonCategory),
      bankClaimedFacts: normalizeStringArray(parsed.bankClaimedFacts),
      jargonDecoded:
        typeof parsed.jargonDecoded === "string" && parsed.jargonDecoded.trim()
          ? parsed.jargonDecoded.trim()
          : "",
      weaknessesAndContradictions: normalizeStringArray(parsed.weaknessesAndContradictions),
      missingBankProof: normalizeStringArray(parsed.missingBankProof),
      quotedRejectionExcerpt:
        typeof parsed.quotedRejectionExcerpt === "string" &&
        parsed.quotedRejectionExcerpt.trim()
          ? parsed.quotedRejectionExcerpt.trim()
          : replyText.slice(0, 220),
      source: "gemini"
    };

    return new Response(
      JSON.stringify({
        analysis,
        fallbackToLocal: false
      } satisfies AnalyzeReplyApiResponse),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      }
    );
  } catch {
    return new Response(
      JSON.stringify({
        analysis: null,
        fallbackToLocal: true
      } satisfies AnalyzeReplyApiResponse),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      }
    );
  }
}
