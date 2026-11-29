"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ImagePlus, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

/** Compresses to an ~800px WebP and uploads to product-images/<businessId>/. Returns the public URL. */
export function ProductImageInput({
  businessId,
  value,
  onChange,
}: {
  businessId: string;
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const t = useTranslations("products.form");
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError(t("notImage"));
    if (file.size > 10 * 1024 * 1024) return setError(t("tooLarge"));
    setBusy(true);
    try {
      const { default: compress } = await import("browser-image-compression");
      const small = await compress(file, {
        maxSizeMB: 0.25,
        maxWidthOrHeight: 800,
        fileType: "image/webp",
        useWebWorker: true,
      });
      const path = `${businessId}/${crypto.randomUUID()}.webp`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("product-images")
        .upload(path, small, { contentType: "image/webp", cacheControl: "31536000" });
      if (uploadError) throw uploadError;
      onChange(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("uploadFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">{t("photo")}</span>
      <div className="flex items-center gap-4">
        <div className="relative flex size-24 items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {value ? (
            <Image src={value} alt={t("photoAlt")} fill sizes="96px" className="object-cover" unoptimized />
          ) : (
            <ImagePlus aria-hidden className="size-8 text-muted-foreground" />
          )}
        </div>
        <div className="grid gap-2">
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? t("uploading") : value ? t("changePhoto") : t("addPhoto")}
          </Button>
          {value ? (
            <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
              <X /> {t("removePhoto")}
            </Button>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={t("addPhoto")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </div>
      {error ? <Alert variant="destructive">{error}</Alert> : null}
    </div>
  );
}
