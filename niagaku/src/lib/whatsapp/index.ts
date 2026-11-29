import { ClickToChatAdapter } from "./click-to-chat";
import { MockAdapter } from "./mock";
import type { WhatsAppAdapter } from "./types";

export * from "./types";
export { buildWaLink, buildWaShareLink } from "./link";
export { ClickToChatAdapter } from "./click-to-chat";
export { MockAdapter } from "./mock";
export * from "./messages";

/**
 * Pick the adapter for the current environment. Phase 0-3: click-to-chat
 * (or mock when WHATSAPP_ADAPTER=mock). Phase 4 adds the Cloud API adapter per business.
 */
export function getWhatsAppAdapter(): WhatsAppAdapter {
  return process.env.WHATSAPP_ADAPTER === "mock" ? new MockAdapter() : new ClickToChatAdapter();
}
