import Image from "next/image";
import { cn } from "@/lib/utils";

export function BusinessAvatar({
  name,
  logoUrl,
  className,
  size = 40,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
  size?: number;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary font-semibold text-secondary-foreground",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {logoUrl ? (
        <Image src={logoUrl} alt="" fill sizes={`${size}px`} className="object-cover" unoptimized />
      ) : (
        <span aria-hidden>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}
