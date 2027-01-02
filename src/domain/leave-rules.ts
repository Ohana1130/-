/**
 * 请假区间规则（纯规则，不碰 IO）。
 * 日期一律按 `YYYY-MM-DD` 解析成 UTC 零点再比，避免本地时区把 23:59 算成次日。
 */
export const LIMITS = {
  /** 单次请假最长天数。来源：PRD §4.3「暂定 7 天」，等辅导员给出书面口径后校准这一处。 */
  maxDaysPerLeave: 7,
} as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDay(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** 含首尾计天数：同日记 1 天，12-28 至 12-30 记 3 天。 */
export function countDays(startDate: string, endDate: string): number {
  const start = toUtcDay(startDate);
  const end = toUtcDay(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return Number.NaN;
  return Math.round((end - start) / MS_PER_DAY) + 1;
}

export type RangeCheck =
  | { ok: true; days: number }
  | { ok: false; code: 'invalid_range' }
  | { ok: false; code: 'over_limit'; limit: number };

/** 区间校验：天数 < 1（结束早于开始）→ invalid_range；超过上限 → over_limit 并带回上限。 */
export function validateRange(startDate: string, endDate: string, maxDays: number = LIMITS.maxDaysPerLeave): RangeCheck {
  const days = countDays(startDate, endDate);
  if (!Number.isFinite(days) || days < 1) return { ok: false, code: 'invalid_range' };
  if (days > maxDays) return { ok: false, code: 'over_limit', limit: maxDays };
  return { ok: true, days };
}
