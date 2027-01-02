import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-2.x 验收测试：只走真实入口（createApp + inject）。Given 用真实入口造：登录 → 提交。
const SEED = [{ stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' }];

let app: Awaited<ReturnType<typeof createApp>>;
let token: string;

beforeEach(async () => {
  app = await createApp(':memory:', { seedUsers: SEED });
  const res = await app.inject({
    method: 'POST',
    url: '/login',
    payload: { stuNo: '20230101', password: 'S@123456' },
  });
  token = (res.json() as { token: string }).token;
});

afterEach(async () => {
  await app.close();
});

type LeaveRow = {
  id: number;
  status: string;
  days: number;
  approverId: number | null;
  approvedAt: string | null;
};

async function submit(startDate: string, endDate: string, reason = '家里有事需要回去处理三天') {
  return app.inject({
    method: 'POST',
    url: '/leave-requests',
    headers: { authorization: `Bearer ${token}` },
    payload: { startDate, endDate, type: 'personal', reason },
  });
}

async function myLeaves(): Promise<LeaveRow[]> {
  const res = await app.inject({
    method: 'GET',
    url: '/leave-requests',
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.statusCode).toBe(200);
  return res.json() as LeaveRow[];
}

describe('US-2 提交请假单', () => {
  it('AC-2.1 提交 3 天事假被受理，落一条待审单且天数记 3 @ac AC-2.1', async () => {
    const res = await submit('2026-12-28', '2026-12-30');
    expect(res.statusCode).toBe(201);

    const rows = await myLeaves();
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe('pending');
    expect(rows[0].days).toBe(3);
    expect(rows[0].approverId).toBeNull();
    expect(rows[0].approvedAt).toBeNull();
  });

  it('AC-2.2 结束日期早于开始日期被拒且库里无新增 @ac AC-2.2', async () => {
    const res = await submit('2026-12-30', '2026-12-28');
    expect(res.statusCode).toBe(400);
    expect((res.json() as { error: string }).error).toBe('invalid_range');

    const rows = await myLeaves();
    expect(rows.length).toBe(0);
  });

  it('AC-2.3 单次第 8 天被拒、提示上限 7 天且库里无新增 @ac AC-2.3', async () => {
    const res = await submit('2026-12-21', '2026-12-28');
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: string; limit?: number };
    expect(body.error).toBe('over_limit');
    expect(body.limit).toBe(7);

    const rows = await myLeaves();
    expect(rows.length).toBe(0);
  });

  it('AC-2.4 起止同日按 1 天受理（不是 0 也不是 2）@ac AC-2.4', async () => {
    const res = await submit('2026-12-29', '2026-12-29');
    expect(res.statusCode).toBe(201);

    const rows = await myLeaves();
    expect(rows.length).toBe(1);
    expect(rows[0].days).toBe(1);
  });
});
