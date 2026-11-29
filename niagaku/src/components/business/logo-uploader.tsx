"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ImagePlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { setLogoAction } from "@/lib/actions/business";

const MAX_INPUT_BYTES = 8 * 1024 * 1024;

/** Compresses the picked image to a ~512px WebP, uploads to logos/<businessId>/, saves the URL. */
export function LogoUploader({
  businessId,
  currentUrl,
  onUploaded,
}: {
  businessId: string;
  currentUrl: string | null;
  onUploaded?: (url: string) => void;
}) {
  const t = useTranslations("logo");
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError(t("notImage"));
    if (file.size > MAX_INPUT_BYTES) return setError(t("tooLarge"));
    setBusy(true);
    try {
      const { default: imageCompression } = await import("browser-image-compression");
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.3,
        maxWidthOrHeight: 512,
        fileType: "image/webp",
        useWebWorker: true,
      });
      const path = `${businessId}/logo-${Date.now().toString(36)}.webp`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("logos")
        .upload(path, compressed, { contentType: "image/webp", cacheControl: "31536000" });
      if (uploadError) throw uploadError;
      const result = await setLogoAction(businessId, path);
      if (!result.ok) throw new Error(result.error);
      setPreview(result.url);
      onUploaded?.(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-4">
        <div className="relative flex size-20 items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {preview ? (
            <Image src={preview} alt={t("alt")} fill sizes="80px" className="object-cover" unoptimized />
          ) : (
            <ImagePlus aria-hidden className="size-8 text-muted-foreground" />
          )}
        </div>
        <div className="grid gap-1">
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? t("uploading") : preview ? t("change") : t("choose")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("hint")}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={t("choose")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />
      </div>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
    </div>
  );
}
