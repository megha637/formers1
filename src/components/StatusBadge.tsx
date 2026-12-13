import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { OrderStatus } from '../types/database';

interface StatusBadgeProps {
  status: OrderStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-[#1A4D2E]/25 bg-[#1A4D2E]/8 px-2.5 py-1 text-xs font-semibold text-[#1A4D2E] whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Confirmed
      </span>
    );
  }

  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-red-700/25 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 whitespace-nowrap shrink-0">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Cancelled
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-amber-700/30 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Pending
    </span>
  );
}
