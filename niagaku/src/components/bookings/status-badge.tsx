import { cn } from "@/lib/utils";
import type { BookingStatus } from "@/lib/bookings/types";

export const BOOKING_STYLES: Record<BookingStatus, string> = {
  pending: "bg-amber-100 text-amber-900 border-amber-300",
  confirmed: "bg-emerald-100 text-emerald-900 border-emerald-300",
  completed: "bg-gray-100 text-gray-800 border-gray-300",
  no_show: "bg-red-50 text-red-900 border-red-200",
  cancelled: "bg-gray-50 text-gray-500 border-gray-200 line-through",
};

export function BookingStatusBadge({ status, label }: { status: BookingStatus; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        BOOKING_STYLES[status],
      )}
      data-status={status}
    >
      {label}
    </span>
  );
}
