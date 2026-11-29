import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/lib/orders/types";

const STYLES: Record<OrderStatus, string> = {
  new: "bg-amber-100 text-amber-900",
  confirmed: "bg-sky-100 text-sky-900",
  preparing: "bg-violet-100 text-violet-900",
  ready: "bg-emerald-100 text-emerald-900",
  completed: "bg-gray-100 text-gray-800",
  cancelled: "bg-red-100 text-red-900",
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: OrderStatus;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        STYLES[status],
        className,
      )}
      data-status={status}
    >
      {label}
    </span>
  );
}
