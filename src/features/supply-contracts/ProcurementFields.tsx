import type { ProcurementTerms } from '@/types/supplyContract'

export default function ProcurementFields({ value, onChange }: { value: ProcurementTerms; onChange: (value: ProcurementTerms) => void }) {
  const minimum = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(100 - value.quantityTolerancePercent)
  return <label className="space-y-1.5 text-sm font-semibold text-slate-700 sm:col-span-2">
    Dung sai thiếu sản lượng (%) <span className="text-rose-600">*</span>
    <input className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      required type="number" min={0} max={49.99} step="0.01" value={value.quantityTolerancePercent}
      onChange={event => onChange({ ...value, quantityTolerancePercent: Number(event.target.value) })}/>
    <span className="block text-xs font-normal leading-5 text-slate-500">Đạt từ {minimum}% sản lượng cam kết có thể gửi lô. Dưới {minimum}% cần gửi bằng chứng thiếu sản lượng tại chi tiết hợp đồng.</span>
  </label>
}
