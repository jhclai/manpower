/**
 * Provider adapters. The rest of the app talks only to these interfaces,
 * so a voice or WhatsApp vendor can be replaced by writing one new adapter.
 * Adapters run on the server only; their API keys never reach the browser.
 */
export type CallOutcome =
  | "interested" | "partially_interested" | "not_available" | "available_later"
  | "rate_mismatch" | "transport_issue" | "accommodation_issue" | "advance_required"
  | "wrong_number" | "no_answer" | "callback_requested" | "not_interested" | "do_not_call";

export type InfoConfidence = "confirmed" | "unconfirmed" | "estimated";

export interface VoiceCallRequest {
  contractorId: string;
  requirementId: string;
  phoneE164: string;
  language: "ta" | "te" | "hi" | "en";
  /** Plain-language brief of the requirement; the AI must not add commitments. */
  brief: string;
}

export interface VoiceCallResult {
  provider: string;
  providerRef: string;
  outcome: CallOutcome;
  confidence: InfoConfidence;
  offeredSkilled?: number;
  offeredUnskilled?: number;
  expectedReportingDate?: string;
  expectedRateNote?: string;
  needsTransport?: boolean;
  needsAccommodation?: boolean;
  needsAdvance?: boolean;
  summary: string;
}

export interface VoiceProvider {
  name: string;
  startCall(req: VoiceCallRequest): Promise<{ providerRef: string }>;
  /** Converts the vendor's webhook payload into our structured result. */
  parseResult(payload: unknown): VoiceCallResult;
}

export interface MessagingProvider {
  name: string;
  /** Only to contractors with recorded WhatsApp consent. */
  sendTemplate(toE164: string, template: string, params: Record<string, string>): Promise<{ providerRef: string }>;
}
