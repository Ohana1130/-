/**
 * 销假的纯规则：只算日期，不碰库、不看角色。
 *
 * 口径来源 PRD §6.5 AC-5.3（本轮虽砍，但它定义的时间边界不能反过来用）：
 * **结束日当天不可销，次日 00:00 起才允许**。
 * "今天"一律按 Asia/Shanghai 算——服务器/测试机在别的时区也不能错一天。
 */
export function shanghaiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(now);
}

/** 日期串（YYYY-MM-DD）加减天数，只用 UTC 做算术避开夏令时与本地时区。 */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + days * 86400000);
  const yyyy = t.getUTCFullYear();
  const mm = String(t.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(t.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** 最早可销假日期 = 结束日期的次日。 */
export function earliestCloseDate(endDate: string): string {
  return shiftDate(endDate, 1);
}

/** 已批准且结束日期早于今天，才算"该销假"（列表里置顶那一批）。 */
export function canClose(status: string, endDate: string, today: string = shanghaiToday()): boolean {
  return status === 'approved' && endDate < today;
}
