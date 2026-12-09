import React from 'react';
import { ownerRoleLabel, type ForecastActionItem } from '@/types/spoilageForecast';

interface ActionItemCardProps {
  action: ForecastActionItem;
  index: number;
}

/**
 * Một giải pháp do AI đề xuất. Không phải quy trình đã duyệt: người quản lý quyết định có làm hay không.
 * Mỗi giải pháp luôn gắn với một nguyên nhân (đánh số từ 1 khi hiển thị).
 */
export const ActionItemCard: React.FC<ActionItemCardProps> = ({ action, index }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
      <span className="flex items-center gap-2 text-xs font-medium text-slate-600">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-600">
          {index + 1}
        </span>
        Giải quyết nguyên nhân số {action.causeIndex + 1}
      </span>
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        {ownerRoleLabel(action.ownerRole)}
      </span>
    </div>

    <h4 className="mt-2.5 text-sm font-bold text-slate-900">{action.text}</h4>

    {action.reason && (
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        <span className="font-semibold text-slate-700">Lý do: </span>
        {action.reason}
      </p>
    )}
  </div>
);
