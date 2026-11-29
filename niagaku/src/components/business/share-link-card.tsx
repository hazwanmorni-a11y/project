"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildWaShareLink } from "@/lib/whatsapp/link";

export function ShareLinkCard({
  url,
  businessName,
  qrHref,
}: {
  url: string;
  businessName: string;
  qrHref?: string;
}) {
  const t = useTranslations("dashboard.share");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("copyFallback"), url);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="rounded-md bg-muted px-3 py-2 font-mono text-sm break-all" data-testid="shop-link">
          {url}
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button variant="outline" onClick={copy} aria-live="polite">
            {copied ? <Check /> : <Copy />}
            {copied ? t("copied") : t("copy")}
          </Button>
          <a href={url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <ExternalLink /> {t("open")}
          </a>
          <a
            href={buildWaShareLink(t("message", { name: businessName, url }))}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "whatsapp" })}
          >
            <Share2 /> {t("whatsapp")}
          </a>
        </div>
        {qrHref ? (
          <a href={qrHref} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {t("qr")}
          </a>
        ) : null}
      </CardContent>
    </Card>
  );
}
