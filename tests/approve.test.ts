import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-3.1：批准后状态与留痕都要能被学生"读回来"，不是只看辅导员那边的返回码。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: 'T1001', password: 'C@123456', role: 'counselor' as const, name: '辅导员C' },
];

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

async function submit(token: string): Promise<number> {
  const res = await app.inject({
    method: 'POST',
    url: '/leave-requests',
    headers: { authorization: `Bearer ${token}` },
    payload: { startDate: '2026-12-28', endDate: '2026-12-30', type: 'personal', reason: '家里有事需要回去处理三天' },
  });
  expect(res.statusCode).toBe(201);
  return (res.json() as { id: number }).id;
}

describe('US-3 辅导员审批', () => {
  it('AC-3.1 批准待审单后状态变已批准并记下审批人与时间，学生侧读得到 @ac AC-3.1', async () => {
    const student = await login('20230101', 'S@123456');
    const id = await submit(student);
    const counselor = await login('T1001', 'C@123456');

    const res = await app.inject({
      method: 'POST',
      url: `/leave-requests/${id}/approve`,
      headers: { authorization: `Bearer ${counselor}` },
    });
    expect(res.statusCode).toBe(200);

    const detail = await app.inject({
      method: 'GET',
      url: `/leave-requests/${id}`,
      headers: { authorization: `Bearer ${student}` },
    });
    expect(detail.statusCode).toBe(200);
    const row = detail.json() as { status: string; approverName: string | null; approvedAt: string | null };
    expect(row.status).toBe('approved');
    expect(row.approverName).toBe('辅导员C');
    expect(row.approvedAt).toBeTruthy();
  });
});
