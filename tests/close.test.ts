import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-5.1：请假结束后"该销假"的单要顶到最上面，销假后状态与销假时间都要留痕。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: 'T1001', password: 'C@123456', role: 'counselor' as const, name: '辅导员C' },
];

/** 以上海时区算"今天"，避免测试机时区不同导致跨天错判（PRD §7 时间口径）。 */
function shanghaiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
}

function shift(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d) + days * 86400000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

let app: Awaited<ReturnType<typeof createApp>>;

beforeEach(async () => {
  app = await createApp(':memory:', { seedUsers: SEED });
});

afterEach(async () => {
  await app.close();
});

async function login(stuNo: string, password: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/login', payload: { stuNo, password } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

async function submit(token: string, startDate: string, endDate: string, reason: string): Promise<number> {
  const res = await app.inject({
    method: 'POST',
    url: '/leave-requests',
    headers: { authorization: `Bearer ${token}` },
    payload: { startDate, endDate, type: 'personal', reason },
  });
  expect(res.statusCode).toBe(201);
  return (res.json() as { id: number }).id;
}

describe('US-5 销假与待销假置顶', () => {
  it('AC-5.1 已到期未销假的单置顶显示，销假后状态变已销假并记下销假时间 @ac AC-5.1', async () => {
    const s = await login('20230101', 'S@123456');
    const c = await login('T1001', 'C@123456');

    const today = shanghaiToday();
    const expiredId = await submit(s, shift(today, -3), shift(today, -1), '已经结束的假');
    const futureId = await submit(s, shift(today, 5), shift(today, 7), '还没开始的假');
    for (const id of [expiredId, futureId]) {
      const res = await app.inject({ method: 'POST', url: `/leave-requests/${id}/approve`, headers: { authorization: `Bearer ${c}` } });
      expect(res.statusCode).toBe(200);
    }

    // ① 打开列表：已到期的那张排在最前，且标成"可销假"
    const list = await app.inject({ method: 'GET', url: '/leave-requests', headers: { authorization: `Bearer ${s}` } });
    expect(list.statusCode).toBe(200);
    const rows = list.json() as Array<{ id: number; status: string; closable?: boolean }>;
    expect(rows[0].id).toBe(expiredId);
    expect(rows[0].closable).toBe(true);
    expect(rows.find((r) => r.id === futureId)?.closable).toBe(false);

    // ② 点销假
    const close = await app.inject({ method: 'POST', url: `/leave-requests/${expiredId}/close`, headers: { authorization: `Bearer ${s}` } });
    expect(close.statusCode).toBe(200);

    // ③ 读回来：状态已销假、销假时间非空，另一张不受影响
    const detail = await app.inject({ method: 'GET', url: `/leave-requests/${expiredId}`, headers: { authorization: `Bearer ${s}` } });
    const row = detail.json() as { status: string; closedAt: string | null };
    expect(row.status).toBe('closed');
    expect(row.closedAt).toBeTruthy();

    const other = await app.inject({ method: 'GET', url: `/leave-requests/${futureId}`, headers: { authorization: `Bearer ${s}` } });
    expect((other.json() as { status: string }).status).toBe('approved');
  });
});
