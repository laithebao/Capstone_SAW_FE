import { parseApiTimestamp } from '@/utils/vietnamTime'
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ROUTES } from '@/constants/routes';
import { getAuthErrorMessage } from '@/services/authService';
import { generateSpoilageForecasts, getLatestSpoilageForecasts } from '@/services/spoilageForecastService';
import {
  formatEvidence,
  type ForecastCauseItem,
  type SpoilageForecastEnvelope,
  type SpoilageForecastResponse,
} from '@/types/spoilageForecast';
import { ActionItemCard } from './ActionItemCard';
import { BatchFacts, BatchFactsDetails, DataQualityNotes } from './BatchFacts';

const timestamp = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const detailLink = (batch: SpoilageForecastResponse) => (
  <Link
    to={ROUTES.OPERATION_PRODUCT_BATCH_DETAIL.replace(':id', String(batch.productBatchId))}
    aria-label={`Xem chi tiết lô hàng ${batch.batchCode}`}
    className="inline-flex shrink-0 items-center justify-center self-start rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
  >
    Chi tiết lô hàng
  </Link>
);

function CauseBlock({ cause, index }: { cause: ForecastCauseItem; index: number }) {
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <p className="text-sm font-semibold text-slate-900">
        <span className="mr-1.5 text-slate-500">{index + 1}.</span>{cause.text}
      </p>
      <div className="mt-2">
        <p className="text-xs font-semibold text-slate-600">Số liệu trong hệ thống</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {cause.evidence.map((item) => (
            <li key={item.factKey} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">
              {item.label}: <strong>{formatEvidence(item)}</strong>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

type GroupTone = 'rose' | 'emerald' | 'amber' | 'slate';

const GROUP_TONES: Record<GroupTone, { box: string; badge: string }> = {
  rose: { box: 'border-rose-200 bg-rose-50/40', badge: 'bg-rose-100 text-rose-800' },
  emerald: { box: 'border-emerald-200 bg-emerald-50/40', badge: 'bg-emerald-100 text-emerald-800' },
  amber: { box: 'border-amber-300 bg-amber-50', badge: 'bg-amber-100 text-amber-900' },
  slate: { box: 'border-slate-300 bg-slate-50', badge: 'bg-slate-200 text-slate-800' },
};

/** Một nhóm lô. Mỗi lô chỉ thuộc đúng một nhóm theo kết quả AI và bước kiểm chứng. */
function BatchGroup({ tone, title, count, description, collapsible = false, defaultOpen = true, children }: {
  tone: GroupTone;
  title: string;
  count: number;
  description: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const style = GROUP_TONES[tone];
  const heading = (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}>{count}</span>
      {title}
    </span>
  );
  const body = (
    <>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
      <div className="mt-3 space-y-2">{children}</div>
    </>
  );
  return collapsible ? (
    <details open={defaultOpen} className={`rounded-lg border p-3 ${style.box}`}>
      <summary className="cursor-pointer">{heading}</summary>
      {body}
    </details>
  ) : (
    <section className={`rounded-lg border p-3 ${style.box}`}>
      <h3>{heading}</h3>
      {body}
    </section>
  );
}

function BatchTitle({ batch }: { batch: SpoilageForecastResponse }) {
  // Tên sản phẩm thường trùng tên loại cây; chỉ hiện loại cây khi khác.
  const showCrop = batch.cropName && batch.cropName.trim().toLowerCase() !== batch.productName.trim().toLowerCase();
  return (
    <>
      <span className="font-mono text-emerald-700">{batch.batchCode}</span>
      {' · '}{batch.productName}
      {showCrop && <span className="ml-2 text-xs font-normal text-slate-500">{batch.cropName}</span>}
    </>
  );
}

/** Số liệu AI ghi nhận còn thiếu của một lô; thu gọn để không lặp danh sách dài ở từng lô. */
function DataGapNote({ batch }: { batch: SpoilageForecastResponse }) {
  if (batch.dataGaps.length === 0) return null;
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer font-medium text-amber-800">Còn thiếu {batch.dataGaps.length} số liệu</summary>
      <p className="mt-1">AI ghi nhận chưa có (danh sách có thể chưa đầy đủ):</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {batch.dataGaps.map((gap) => <li key={gap.factKey}>{gap.label}</li>)}
      </ul>
    </details>
  );
}

/** Dòng một lô ở các nhóm không phải "có nguy cơ". */
function BatchRow({ batch, children }: { batch: SpoilageForecastResponse; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-slate-900"><BatchTitle batch={batch} /></p>
        {children}
        <DataQualityNotes items={batch.dataQuality} />
        <BatchFactsDetails batch={batch} />
        <DataGapNote batch={batch} />
      </div>
      {detailLink(batch)}
    </div>
  );
}

function AtRiskBatch({ batch }: { batch: SpoilageForecastResponse }) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-start">
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900">
          <BatchTitle batch={batch} />
          {(batch.dataQuality?.length ?? 0) > 0 && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
              {batch.dataQuality?.length} lưu ý dữ liệu
            </span>
          )}
          {batch.dataGaps.length > 0 && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
              Còn thiếu {batch.dataGaps.length} số liệu
            </span>
          )}
        </summary>
        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 text-sm text-slate-700">
          <DataQualityNotes items={batch.dataQuality} />
          {(batch.facts?.length ?? 0) > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900">Số liệu AI đã nhận cho lô này</h3>
              <div className="mt-2"><BatchFacts batch={batch} /></div>
            </div>
          )}
          <div>
            <h3 className="text-sm font-bold text-slate-900">Nguyên nhân</h3>
            <ul className="mt-2 space-y-2">
              {batch.causes.map((cause, index) => <CauseBlock key={index} cause={cause} index={index} />)}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Giải pháp AI đề xuất</h3>
            {batch.actions.length > 0 ? (
              <div className="mt-2 grid gap-2 lg:grid-cols-2">
                {batch.actions.map((action, index) => <ActionItemCard key={index} action={action} index={index} />)}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">AI chưa đề xuất giải pháp phù hợp cho các nguyên nhân trên.</p>
            )}
          </div>
          <DataGapNote batch={batch} />
          <p className="text-xs text-slate-500">Nhận định lúc {timestamp.format(parseApiTimestamp(batch.generatedAt))}</p>
        </div>
      </details>
      {detailLink(batch)}
    </article>
  );
}

export function WarehouseSpoilageForecast() {
  const [result, setResult] = useState<SpoilageForecastEnvelope | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [error, setError] = useState('');
  const runRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const loaded = await getLatestSpoilageForecasts(controller.signal);
        if (!controller.signal.aborted) setResult(loaded);
      } catch (cause) {
        if (!controller.signal.aborted) setError(getAuthErrorMessage(cause, 'Không thể tải kết quả phân tích đã lưu.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => {
      controller.abort();
      runRequest.current?.abort();
    };
  }, []);

  async function runAnalysis() {
    if (runRequest.current) return;
    const controller = new AbortController();
    runRequest.current = controller;
    setRunning(true);
    setError('');
    try {
      const generated = await generateSpoilageForecasts(controller.signal);
      if (!controller.signal.aborted) {
        setResult(generated);
        setHasRun(true);
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(getAuthErrorMessage(cause, 'Không thể chạy phân tích AI. Vui lòng thử lại.'));
    } finally {
      runRequest.current = null;
      if (!controller.signal.aborted) setRunning(false);
    }
  }

  const batches = result?.batches ?? [];
  const atRisk = batches.filter((batch) => batch.status === 'AT_RISK');
  // Các nhóm hiển thị loại trừ lẫn nhau. Lô NO_BASIS (chưa kết luận được) không hiển thị.
  const notAtRisk = batches.filter((batch) => batch.status === 'NOT_AT_RISK');
  const unassessed = batches.filter((batch) => batch.status === 'UNASSESSED');
  // Thiếu số liệu là thuộc tính của lô, không phải một nhóm; đếm để tóm tắt.
  const shown = batches.filter((batch) => batch.status !== 'NO_BASIS');
  const withGapsCount = shown.filter((batch) => batch.status !== 'UNASSESSED' && batch.dataGaps.length > 0).length;
  const withQualityCount = shown.filter((batch) => (batch.dataQuality?.length ?? 0) > 0).length;
  // Lô đủ điều kiện nhưng chưa có bản ghi nào (chưa từng chạy phân tích).
  const neverRun = result ? Math.max(0, result.eligibleBatchCount - batches.length) : 0;
  const generatedAt = result?.generatedAt ? timestamp.format(parseApiTimestamp(result.generatedAt)) : null;

  let status = '';
  if (loading) status = 'Đang tải kết quả đã lưu…';
  else if (running) status = 'AI đang phân tích các lô trong kho. Kết quả sẽ hiển thị khi hoàn tất.';
  else if (result && result.eligibleBatchCount === 0) status = 'Hiện không có lô đang lưu kho (IN_STOCK) còn tồn.';
  else if (batches.length > 0) {
    status = `${hasRun ? 'Vừa phân tích' : 'Lần phân tích gần nhất'}${generatedAt ? ` lúc ${generatedAt}` : ''}: `
      + `${result?.eligibleBatchCount ?? batches.length} lô đang lưu kho`
      + (neverRun > 0 ? `, trong đó ${neverRun} lô chưa được phân tích. Hãy chạy phân tích để cập nhật.` : '.');
  } else if (!error) status = 'Chưa có kết quả phân tích cho các lô đang lưu kho.';

  const summary: { key: string; label: string; count: number; className: string }[] = [
    { key: 'risk', label: 'Có nguy cơ', count: atRisk.length, className: 'bg-rose-100 text-rose-800' },
    { key: 'ok', label: 'AI không thấy nguy cơ', count: notAtRisk.length, className: 'bg-emerald-100 text-emerald-800' },
    { key: 'unassessed', label: 'Chưa xét được (lỗi)', count: unassessed.length, className: 'bg-slate-200 text-slate-800' },
  ].filter((item) => item.count > 0);

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-900">AI phân tích lô có nguy cơ hao hụt</h2>
          <p className="mt-1 text-sm text-slate-500">AI xét tất cả lô đang lưu kho (IN_STOCK) còn tồn.</p>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            Gợi ý do AI, dựa trên số liệu đã ghi nhận và tài liệu; không thay quyết định của quản lý.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || running}
          onClick={() => void runAnalysis()}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
        >
          {running ? 'Đang phân tích…' : 'Chạy phân tích toàn kho'}
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <p role="status" className="text-sm text-slate-600">{status}</p>

      {!loading && !running && summary.length > 0 && (
        <ul aria-label="Tóm tắt kết quả theo nhóm" className="flex flex-wrap gap-2 text-xs">
          {summary.map((item) => (
            <li key={item.key} className={`rounded-full px-3 py-1 font-semibold ${item.className}`}>
              {item.label}: {item.count}
            </li>
          ))}
          {withQualityCount > 0 && (
            <li className="rounded-full border border-amber-300 bg-white px-3 py-1 font-medium text-amber-900">
              {withQualityCount} lô có lưu ý chất lượng dữ liệu (xem trong từng lô)
            </li>
          )}
          {withGapsCount > 0 && (
            <li className="rounded-full border border-amber-300 bg-white px-3 py-1 font-medium text-amber-900">
              {withGapsCount} lô còn thiếu số liệu (xem trong từng lô)
            </li>
          )}
        </ul>
      )}

      {atRisk.length > 0 && (
        <BatchGroup
          tone="rose"
          title="Có nguy cơ hao hụt"
          count={atRisk.length}
          description="AI nêu nguy cơ và còn ít nhất một nguyên nhân đã được hệ thống đối chiếu với số liệu trong hệ thống. Mở từng lô để xem nguyên nhân và giải pháp đề xuất."
        >
          {atRisk.map((batch) => <AtRiskBatch key={batch.productBatchId} batch={batch} />)}
        </BatchGroup>
      )}

      {atRisk.length === 0 && notAtRisk.length > 0 && (
        <p className="text-sm text-slate-600">AI không nêu lô nào có nguy cơ hao hụt.</p>
      )}

      {notAtRisk.length > 0 && (
        <BatchGroup
          tone="emerald"
          title="AI không thấy nguy cơ"
          count={notAtRisk.length}
          description="AI không nêu nguy cơ và lý do có dẫn số liệu đã được hệ thống kiểm chứng. Đây là nhận định theo số liệu hiện có, không phải cam kết an toàn."
          collapsible
          defaultOpen={false}
        >
          {notAtRisk.map((batch) => (
            <BatchRow key={batch.productBatchId} batch={batch}>
              <p className="text-xs text-slate-600">{batch.notAtRiskReason}</p>
            </BatchRow>
          ))}
        </BatchGroup>
      )}

      {unassessed.length > 0 && (
        <BatchGroup
          tone="slate"
          title="Chưa xét được do lỗi hệ thống"
          count={unassessed.length}
          description="AI hoặc kho tài liệu gặp lỗi khi xử lý các lô này nên chưa có nhận định nào. Hãy chạy lại phân tích để thử lần nữa."
          collapsible
        >
          {unassessed.map((batch) => (
            <BatchRow key={batch.productBatchId} batch={batch} />
          ))}
        </BatchGroup>
      )}
    </section>
  );
}
