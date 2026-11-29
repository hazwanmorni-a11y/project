/**
 * One interface for every way NiagaKu talks to WhatsApp.
 * UI code depends on this, never on a specific adapter or on Meta's API.
 */
export type WhatsAppChannel = "click_to_chat" | "cloud_api" | "mock";

export type OutgoingText = {
  /** Recipient in E.164 */
  to: string;
  text: string;
};

export type SendResult =
  /** Person must tap the link and press send (Level 1). */
  | { kind: "link"; url: string }
  /** Sent by the platform (Level 2, Phase 4+). */
  | { kind: "sent"; messageId: string }
  | { kind: "failed"; error: string };

export interface WhatsAppAdapter {
  readonly channel: WhatsAppChannel;
  sendText(message: OutgoingText): Promise<SendResult>;
}
