import type { ForecastDataQualityItem, ForecastFactItem, SpoilageForecastResponse } from '@/types/spoilageForecast';

/**
 * Số liệu AI đã nhận cho một lô, hiển thị theo thứ tự cố định để các lô so sánh được với nhau.
 * Lấy từ bảng số liệu đã lưu cùng nhận định, không phải do AI chọn.
 */

type Tone = 'normal' | 'warn' | 'danger';

interface Chip {
  key: string;
  label: string;
  value: string;
  missing: boolean;
  tone: Tone;
}

const MISSING = 'thiếu';

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function display(fact: ForecastFactItem): string {
  if (fact.value === MISSING) return MISSING;
  if (fact.key === 'harvestDate' || fact.key === 'expiryDate') return formatDate(fact.value);
  return fact.unit ? `${fact.value} ${fact.unit}` : fact.value;
}

/** Ghép hai mốc của dải chuẩn thành một chip, ví dụ "2–10 °C"; thiếu cả hai mốc thì ghi "thiếu". */
function rangeChip(
  facts: Map<string, ForecastFactItem>, key: string, label: string, minKey: string, maxKey: string, unit: string,
): Chip | null {
  const min = facts.get(minKey);
  const max = facts.get(maxKey);
  if (!min && !max) return null;
  const a = min && min.value !== MISSING ? min.value : null;
  const b = max && max.value !== MISSING ? max.value : null;
  let value = MISSING;
  if (a && b) value = `${a}–${b} ${unit}`;
  else if (a) value = `từ ${a} ${unit}`;
  else if (b) value = `đến ${b} ${unit}`;
  return { key, label, value, missing: value === MISSING, tone: 'normal' };
}

function factChip(facts: Map<string, ForecastFactItem>, key: string): Chip | null {
  const fact = facts.get(key);
  if (!fact) return null;
  const missing = fact.value === MISSING;
  let tone: Tone = 'normal';
  const number = Number(fact.value);
  if (!missing && Number.isFinite(number)) {
    if (key === 'daysUntilExpiry' && number < 0) tone = 'danger';
    if (key === 'shelfLifeConsumed' && number >= 100) tone = 'danger';
    if ((key === 'env.tempOutOfRangeCount' || key === 'env.humOutOfRangeCount') && number > 0) tone = 'warn';
  }
  return { key, label: fact.label, value: display(fact), missing, tone };
}

const TIME_KEYS = ['harvestDate', 'daysFromHarvest', 'expiryDate', 'daysUntilExpiry', 'shelfLifeDays', 'shelfLifeConsumed'];
const ENV_KEYS = [
  'env.count', 'env.historyDays', 'env.daysSinceLastLog',
  'env.tempMin', 'env.tempAvg', 'env.tempMax', 'env.latestTemp',
  'env.humAvg', 'env.latestHum',
  'env.tempOutOfRangeCount', 'env.humOutOfRangeCount',
];

const TONE_CLASSES: Record<Tone, string> = {
  normal: 'bg-slate-100 text-slate-700',
  warn: 'bg-amber-100 text-amber-900',
  danger: 'bg-rose-100 text-rose-800',
};

function ChipGroup({ title, chips }: { title: string; chips: Chip[] }) {
  if (chips.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-semibold text-slate-600">{title}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <li
            key={chip.key}
            className={`rounded-full px-2.5 py-0.5 text-xs ${chip.missing ? 'bg-slate-50 text-slate-500 ring-1 ring-slate-200' : TONE_CLASSES[chip.tone]}`}
          >
            {chip.label}: <strong className={chip.missing ? 'font-medium italic' : undefined}>{chip.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bảng số liệu cố định của lô. Trả về null khi bản ghi cũ không có bảng số liệu. */
export function BatchFacts({ batch }: { batch: SpoilageForecastResponse }) {
  const facts = new Map((batch.facts ?? []).map((fact) => [fact.key, fact]));
  const time = TIME_KEYS.map((key) => factChip(facts, key)).filter((chip): chip is Chip => chip !== null);
  const range = [
    rangeChip(facts, 'range.temp', 'Nhiệt độ chuẩn của lô', 'range.tempMin', 'range.tempMax', '°C'),
    rangeChip(facts, 'range.hum', 'Độ ẩm chuẩn của lô', 'range.humMin', 'range.humMax', '%'),
  ].filter((chip): chip is Chip => chip !== null);
  const env = ENV_KEYS.map((key) => factChip(facts, key)).filter((chip): chip is Chip => chip !== null);
  if (time.length + range.length + env.length === 0) return null;

  return (
    <div className="space-y-2" data-testid="batch-facts">
      <ChipGroup title="Thời gian bảo quản và hạn công bố" chips={time} />
      <ChipGroup title="Dải bảo quản chuẩn (dùng để so sánh số đo)" chips={range} />
      <ChipGroup title="Lịch sử nhiệt độ, độ ẩm đã ghi nhận" chips={env} />
    </div>
  );
}

/** Khối "Số liệu AI đã nhận" thu gọn được, dùng ở các dòng lô không mở sẵn. */
export function BatchFactsDetails({ batch }: { batch: SpoilageForecastResponse }) {
  if (!batch.facts || batch.facts.length === 0) return null;
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer font-medium text-slate-700">Số liệu AI đã nhận cho lô này</summary>
      <div className="mt-2"><BatchFacts batch={batch} /></div>
    </details>
  );
}

/** Cảnh báo chất lượng dữ liệu của lô (hệ thống tính, không do AI). */
export function DataQualityNotes({ items }: { items?: ForecastDataQualityItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div role="note" className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
      <p className="font-semibold">Lưu ý chất lượng dữ liệu ({items.length})</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {items.map((item, index) => <li key={`${item.code}-${index}`}>{item.message}</li>)}
      </ul>
    </div>
  );
}
