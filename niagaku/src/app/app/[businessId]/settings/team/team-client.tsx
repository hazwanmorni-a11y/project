"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, Share2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { inviteStaffAction, removeMemberAction, revokeInviteAction } from "@/lib/actions/team";
import { buildWaShareLink } from "@/lib/whatsapp/link";
import { staffInviteMessage } from "@/lib/whatsapp/messages";

export function InviteForm({ businessId, businessName }: { businessId: string; businessName: string }) {
  const t = useTranslations("settings.team");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; emailSent: boolean; email: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid grid-cols-1 gap-4">
      <form
        noValidate
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          startTransition(async () => {
            const r = await inviteStaffAction(businessId, { email });
            if (!r.ok) {
              setError(r.fieldErrors?.email ?? r.error);
              return;
            }
            setResult({ url: r.inviteUrl, emailSent: r.emailSent, email: email.trim().toLowerCase() });
            setEmail("");
            router.refresh();
          });
        }}
      >
        <Field id="invite-email" label={t("emailLabel")} error={error ?? undefined}>
          <Input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" disabled={pending || !email.trim()}>
          {pending ? t("inviting") : t("invite")}
        </Button>
      </form>
      {result ? (
        <Alert variant="success" className="grid gap-3">
          <p>
            {result.emailSent ? t("sent", { email: result.email }) : t("notSent", { email: result.email })}
          </p>
          <p className="font-mono text-xs break-all" data-testid="invite-link">
            {result.url}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => navigator.clipboard?.writeText(result.url)}>
              <Copy /> {t("copyLink")}
            </Button>
            <a
              className={buttonVariants({ variant: "whatsapp", size: "sm" })}
              href={buildWaShareLink(staffInviteMessage(businessName, result.url))}
              target="_blank"
              rel="noreferrer"
            >
              <Share2 /> {t("shareWhatsapp")}
            </a>
          </div>
        </Alert>
      ) : null}
    </div>
  );
}

export function RemoveMemberButton({
  businessId,
  userId,
  label,
}: {
  businessId: string;
  userId: string;
  label: string;
}) {
  const t = useTranslations("settings.team");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      aria-label={t("removeLabel", { name: label })}
      onClick={() => {
        if (!window.confirm(t("removeConfirm", { name: label }))) return;
        startTransition(async () => {
          const r = await removeMemberAction(businessId, userId);
          if (!r.ok) window.alert(r.error);
          router.refresh();
        });
      }}
    >
      {t("remove")}
    </Button>
  );
}

export function RevokeInviteButton({ businessId, inviteId }: { businessId: string; inviteId: string }) {
  const t = useTranslations("settings.team");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await revokeInviteAction(businessId, inviteId);
          if (!r.ok) window.alert(r.error);
          router.refresh();
        })
      }
    >
      {t("revoke")}
    </Button>
  );
}
