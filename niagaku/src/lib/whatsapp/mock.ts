import { normalizePhone } from "../phone";
import type { OutgoingText, SendResult, WhatsAppAdapter } from "./types";

export type MockSent = OutgoingText & { messageId: string; at: Date };

/** For tests and local development: records messages instead of sending them. */
export class MockAdapter implements WhatsAppAdapter {
  readonly channel = "mock" as const;
  readonly sent: MockSent[] = [];
  private counter = 0;

  async sendText(message: OutgoingText): Promise<SendResult> {
    if (!normalizePhone(message.to)) return { kind: "failed", error: "Invalid number" };
    const messageId = `mock-${++this.counter}`;
    this.sent.push({ ...message, messageId, at: new Date() });
    return { kind: "sent", messageId };
  }

  reset(): void {
    this.sent.length = 0;
    this.counter = 0;
  }
}
