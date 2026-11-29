/** Pre-filled message bodies. Keep them short, friendly and readable on a phone. */
export function greetingMessage(businessName: string): string {
  return `Hi ${businessName}! 👋\nI found you on NiagaKu and would like to ask something.`;
}

export function staffInviteMessage(businessName: string, inviteUrl: string): string {
  return `Hi! You're invited to join ${businessName} on NiagaKu as staff.\n\nOpen this link to accept:\n${inviteUrl}`;
}
