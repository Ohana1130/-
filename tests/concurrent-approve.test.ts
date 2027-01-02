import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-3.3：两个辅导员的批准请求同一时刻发出，只认先到的一次；后到者被拒且知道是谁批的。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: 'T1001', password: 'C@123456', role: 'counselor' as const, name: '辅导员C' },
  { stuNo: 'T1002', password: 'D@123456', role: 'counselor' as const, name: '辅导员D' },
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

describe('US-3 并发审批只认一次', () => {
  it('AC-3.3 两人同时批准只有一个生效，另一个被拒并看到已被谁批准，库中只有一次留痕 @ac AC-3.3', async () => {
    const student = await login('20230101', 'S@123456');
    const id = await submit(student);
    const c1 = await login('T1001', 'C@123456');
    const c2 = await login('T1002', 'D@123456');

    const approve = (token: string) =>
      app.inject({
        method: 'POST',
        url: `/leave-requests/${id}/approve`,
        headers: { authorization: `Bearer ${token}` },
      });

    // 同一事件循环里并发发起，不人为错开
    const [a, b] = await Promise.all([approve(c1), approve(c2)]);
    const codes = [a.statusCode, b.statusCode].sort((x, y) => x - y);
    expect(codes).toEqual([200, 409]);

    const winner = a.statusCode === 200 ? '辅导员C' : '辅导员D';
    const rejected = a.statusCode === 409 ? a : b;
    const rejectedBody = rejected.json() as { error: string; approvedByName?: string; approvedAt?: string };
    expect(rejectedBody.error).toBe('already_decided');
    expect(rejectedBody.approvedByName).toBe(winner);
    expect(rejectedBody.approvedAt).toBeTruthy();

    const detail = await app.inject({
      method: 'GET',
      url: `/leave-requests/${id}`,
      headers: { authorization: `Bearer ${student}` },
    });
    const row = detail.json() as {
      status: string;
      approverId: number | null;
      approverName: string | null;
      approvedAt: string | null;
    };
    expect(row.status).toBe('approved');
    expect(row.approverName).toBe(winner);
    expect(row.approverId).not.toBeNull();
    expect(row.approvedAt).toBeTruthy();
  });
});
