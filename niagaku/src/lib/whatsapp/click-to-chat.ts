import { buildWaLink } from "./link";
import type { OutgoingText, SendResult, WhatsAppAdapter } from "./types";

/** Level 1: returns a wa.me link; nothing is sent until the person taps send. */
export class ClickToChatAdapter implements WhatsAppAdapter {
  readonly channel = "click_to_chat" as const;

  async sendText({ to, text }: OutgoingText): Promise<SendResult> {
    try {
      return { kind: "link", url: buildWaLink(to, text) };
    } catch (error) {
      return { kind: "failed", error: error instanceof Error ? error.message : String(error) };
    }
  }
}
