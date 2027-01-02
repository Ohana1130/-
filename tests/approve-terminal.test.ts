import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-3.4：终态不可再改——已驳回的单被另一个辅导员批，必须被拒且不新增留痕。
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

describe('US-3 终态不可再改', () => {
  it('AC-3.4 对已驳回的单再批准被拒，状态仍已驳回且审批人与时间为空 @ac AC-3.4', async () => {
    const student = await login('20230101', 'S@123456');
    const id = await submit(student);
    const c1 = await login('T1001', 'C@123456');
    const c2 = await login('T1002', 'D@123456');

    const rejected = await app.inject({
      method: 'POST',
      url: `/leave-requests/${id}/reject`,
      headers: { authorization: `Bearer ${c1}` },
      payload: { reason: '材料不全，补病历再来' },
    });
    expect(rejected.statusCode).toBe(200);

    const approve = await app.inject({
      method: 'POST',
      url: `/leave-requests/${id}/approve`,
      headers: { authorization: `Bearer ${c2}` },
    });
    expect(approve.statusCode).toBe(409);
    expect((approve.json() as { error: string }).error).toBe('already_decided');

    const detail = await app.inject({
      method: 'GET',
      url: `/leave-requests/${id}`,
      headers: { authorization: `Bearer ${student}` },
    });
    const row = detail.json() as {
      status: string;
      approverId: number | null;
      approvedAt: string | null;
      rejectReason: string | null;
    };
    expect(row.status).toBe('rejected');
    expect(row.approverId).toBeNull();
    expect(row.approvedAt).toBeNull();
    expect(row.rejectReason).toBe('材料不全，补病历再来');
  });
});
