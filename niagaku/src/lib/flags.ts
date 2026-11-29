/** Feature flags. Read from NEXT_PUBLIC_* so client and server agree. */
export const flags = {
  phoneOtp: process.env.NEXT_PUBLIC_FEATURE_PHONE_OTP === "true",
} as const;
