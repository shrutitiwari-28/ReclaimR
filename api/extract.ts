export const config = {
  runtime: "edge"
};

export interface ExtractionResponse {
  type: "UPI_P2P" | "UPI_MERCHANT" | "IMPS" | "ATM" | "CARD" | null;
  status: "failed" | "pending" | null;
  date: string | null;
  amount: number | null;
  bank: string | null;
  txn_id: string | null;
  confidence: Record<string, number>;
  fallbackToManual: boolean;
}

const SYSTEM_PROMPT = `Extract payment failure details from this Indian bank/UPI screenshot.
Return ONLY valid JSON matching:
{"type":"UPI_P2P|UPI_MERCHANT|IMPS|ATM|CARD|null","status":"failed|pending|null","date":"YYYY-MM-DD|null","amount":number|null,"bank":"string|null","txn_id":"string|null","confidence":{"type":0-1,"date":0-1,"amount":0-1,"txn_id":0-1}}
Do not guess missing fields; set uncertain fields to null with confidence < 0.6.`;

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const body = await req.json();
    const imageBase64: string | undefined = body?.imageBase64;
    const mimeType: string = body?.mimeType || "image/png";

    if (!imageBase64) {
      return new Response(
        JSON.stringify({
          type: null,
          status: null,
          date: null,
          amount: null,
          bank: null,
          txn_id: null,
          confidence: {},
          fallbackToManual: true
        } satisfies ExtractionResponse),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          type: null,
          status: null,
          date: null,
          amount: null,
          bank: null,
          txn_id: null,
          confidence: {},
          fallbackToManual: true
        } satisfies ExtractionResponse),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: SYSTEM_PROMPT },
                { inline_data: { mime_type: mimeType, data: imageBase64 } }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0
          }
        })
      }
    );

    if (!res.ok) {
      return new Response(
        JSON.stringify({
          type: null,
          status: null,
          date: null,
          amount: null,
          bank: null,
          txn_id: null,
          confidence: {},
          fallbackToManual: true
        } satisfies ExtractionResponse),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(rawText);

    const payload: ExtractionResponse = {
      type: parsed.type ?? null,
      status: parsed.status ?? null,
      date: parsed.date ?? null,
      amount: typeof parsed.amount === "number" ? parsed.amount : null,
      bank: parsed.bank ?? null,
      txn_id: parsed.txn_id ?? null,
      confidence: parsed.confidence ?? {},
      fallbackToManual: false
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return new Response(
      JSON.stringify({
        type: null,
        status: null,
        date: null,
        amount: null,
        bank: null,
        txn_id: null,
        confidence: {},
        fallbackToManual: true
      } satisfies ExtractionResponse),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }
}
