import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg bg-primary text-base font-bold text-primary-foreground",
        className,
      )}
    >
      N
    </span>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-lg font-semibold", className)}>
      <BrandMark />
      NiagaKu
    </span>
  );
}
