"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Download, Printer } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function QrShare({
  url,
  slug,
  businessName,
  logoUrl,
}: {
  url: string;
  slug: string;
  businessName: string;
  logoUrl: string | null;
}) {
  const t = useTranslations("share");
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: "#111827" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [url]);

  return (
    <div className="grid grid-cols-1 gap-6">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>{t("qrTitle")}</CardTitle>
          <CardDescription>{t("qrDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="mx-auto size-48 rounded-xl border bg-white p-2">
            {qr ? (
              <Image
                src={qr}
                alt={t("qrAlt", { url })}
                width={176}
                height={176}
                unoptimized
                data-testid="qr-image"
              />
            ) : null}
          </div>
          <div className="grid gap-2">
            <p className="font-mono text-sm break-all">{url}</p>
            <a
              href={qr ?? undefined}
              download={`${slug}-qr.png`}
              aria-disabled={!qr}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              <Download className="size-4" /> {t("download")}
            </a>
            <Button variant="outline" onClick={() => window.print()} disabled={!qr}>
              <Printer /> {t("print")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* A4 poster: shown as a preview here, printed alone (see globals.css). */}
      <div className="print-poster mx-auto w-full max-w-md rounded-xl border bg-white p-8 text-center text-gray-900 shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        {logoUrl ? (
          <div className="relative mx-auto mb-4 size-24 overflow-hidden rounded-2xl">
            <Image src={logoUrl} alt="" fill sizes="96px" className="object-cover" unoptimized />
          </div>
        ) : null}
        <p className="text-3xl font-bold print:text-5xl">{businessName}</p>
        <p className="mt-2 text-lg print:mt-4 print:text-3xl">{t("posterHeadline")}</p>
        <div className="mx-auto my-6 w-full max-w-[16rem] print:my-10 print:max-w-[12cm]">
          {qr ? (
            <Image src={qr} alt="" width={512} height={512} className="h-auto w-full" unoptimized />
          ) : null}
        </div>
        <p className="text-base font-medium print:text-2xl">{t("posterSteps")}</p>
        <p className="mt-2 font-mono text-sm break-all print:mt-4 print:text-xl">
          {url.replace(/^https?:\/\//, "")}
        </p>
        <p className="mt-6 text-xs text-gray-500 print:text-base">{t("posterFooter")}</p>
      </div>
    </div>
  );
}
