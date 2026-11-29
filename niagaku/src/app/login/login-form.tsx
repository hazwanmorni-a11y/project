"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Mail, Smartphone } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { normalizePhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Method = "email" | "phone";
type Step = "enter" | "verify";

export function LoginForm({
  next,
  phoneEnabled,
  linkError,
}: {
  next: string;
  phoneEnabled: boolean;
  linkError: string | null;
}) {
  const t = useTranslations("login");
  const router = useRouter();
  const [method, setMethod] = useState<Method>("email");
  const [step, setStep] = useState<Step>("enter");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(linkError ? t("linkInvalid") : null);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const supabase = createClient();
    setBusy(true);
    try {
      if (method === "email") {
        const email = identifier.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          setError(t("emailInvalid"));
          return;
        }
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}${next}`, shouldCreateUser: true },
        });
        if (error) throw error;
        setIdentifier(email);
      } else {
        const phone = normalizePhone(identifier);
        if (!phone) {
          setError(t("phoneInvalid"));
          return;
        }
        const { error } = await supabase.auth.signInWithOtp({ phone });
        if (error) throw error;
        setIdentifier(phone);
      }
      setStep("verify");
    } catch (e) {
      const status = (e as { status?: number }).status;
      const message = e instanceof Error ? e.message : "";
      setError(
        status === 429 || /security purposes|rate limit/i.test(message)
          ? t("rateLimited")
          : t("genericError"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const token = code.replace(/\D/g, "");
    const { error } =
      method === "email"
        ? await supabase.auth.verifyOtp({ email: identifier, token, type: "email" })
        : await supabase.auth.verifyOtp({ phone: identifier, token, type: "sms" });
    setBusy(false);
    if (error) {
      setError(t("codeInvalid"));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (step === "verify") {
    return (
      <form onSubmit={verify} className="grid gap-4" noValidate>
        <Alert variant="success">
          {method === "email" ? t("emailSent", { email: identifier }) : t("smsSent", { phone: identifier })}
        </Alert>
        <Field id="otp" label={t("codeLabel")} hint={t("codeHint")} error={error ?? undefined}>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </Field>
        <Button type="submit" size="lg" disabled={busy || code.replace(/\D/g, "").length < 6}>
          {t("verify")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setStep("enter");
            setCode("");
            setError(null);
          }}
        >
          {t("useDifferent")}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={send} className="grid gap-4" noValidate>
      {phoneEnabled ? (
        <div
          role="tablist"
          aria-label={t("methodLabel")}
          className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1"
        >
          {(["email", "phone"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={method === m}
              onClick={() => {
                setMethod(m);
                setIdentifier("");
                setError(null);
              }}
              className={cn(
                "inline-flex h-9 items-center justify-center gap-2 rounded-md text-sm font-medium",
                method === m ? "bg-background shadow-sm" : "text-muted-foreground",
              )}
            >
              {m === "email" ? <Mail className="size-4" /> : <Smartphone className="size-4" />}
              {t(m === "email" ? "methodEmail" : "methodPhone")}
            </button>
          ))}
        </div>
      ) : null}
      {method === "email" ? (
        <Field id="email" label={t("emailLabel")} error={error ?? undefined}>
          <Input
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
        </Field>
      ) : (
        <Field id="phone" label={t("phoneLabel")} hint={t("phoneHint")} error={error ?? undefined}>
          <Input
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="712 3456"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
        </Field>
      )}
      <Button type="submit" size="lg" disabled={busy || !identifier.trim()}>
        {method === "email" ? t("sendLink") : t("sendCode")}
      </Button>
    </form>
  );
}
