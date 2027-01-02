import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-5.2：假还没休完就不能销假——拒绝时要告诉学生最早哪天能销，而不是只给一个错误码。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: 'T1001', password: 'C@123456', role: 'counselor' as const, name: '辅导员C' },
];

function shanghaiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
}

function shift(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d) + days * 86400000);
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

describe('US-5 不到期不许销假', () => {
  it('AC-5.2 结束日期未到就销假被拒，提示最早可销日期，状态仍已批准 @ac AC-5.2', async () => {
    const s = await login('20230101', 'S@123456');
    const c = await login('T1001', 'C@123456');

    const today = shanghaiToday();
    const tomorrow = shift(today, 1);
    const create = await app.inject({
      method: 'POST',
      url: '/leave-requests',
      headers: { authorization: `Bearer ${s}` },
      payload: { startDate: today, endDate: tomorrow, type: 'personal', reason: '明天才结束的假' },
    });
    expect(create.statusCode).toBe(201);
    const id = (create.json() as { id: number }).id;
    expect(
      (await app.inject({ method: 'POST', url: `/leave-requests/${id}/approve`, headers: { authorization: `Bearer ${c}` } })).statusCode,
    ).toBe(200);

    const close = await app.inject({ method: 'POST', url: `/leave-requests/${id}/close`, headers: { authorization: `Bearer ${s}` } });
    expect(close.statusCode).toBe(400);
    const body = close.json() as { error: string; earliestCloseDate?: string };
    expect(body.error).toBe('not_yet_closable');
    // 结束日期的次日 00:00 起才允许
    expect(body.earliestCloseDate).toBe(shift(tomorrow, 1));

    const detail = await app.inject({ method: 'GET', url: `/leave-requests/${id}`, headers: { authorization: `Bearer ${s}` } });
    const row = detail.json() as { status: string; closedAt: string | null };
    expect(row.status).toBe('approved');
    expect(row.closedAt).toBeNull();
  });
});
