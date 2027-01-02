import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { FastifyInstance } from 'fastify';

// AC-1.3 的验收测试：学生用自己会话直接点审批必须被拒，且单据状态与审批留痕一个字都不能变。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: 'T1001', password: 'C@123456', role: 'counselor' as const, name: '辅导员C' },
];

let app: FastifyInstance;

beforeEach(async () => {
  app = await createApp(':memory:', { seedUsers: SEED });
});

afterEach(async () => {
  await app.close();
});

async function loginAs(stuNo: string, password: string): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/login', payload: { stuNo, password } });
  expect(res.statusCode).toBe(200);
  return (res.json() as { token: string }).token;
}

describe('US-1 越权：学生不能审批', () => {
  it('AC-1.3 学生对自己的待审单发起批准被拒、状态仍待审、审批人与审批时间为空 @ac AC-1.3', async () => {
    const token = await loginAs('20230101', 'S@123456');
    const auth = { authorization: `Bearer ${token}` };

    const created = await app.inject({
      method: 'POST',
      url: '/leave-requests',
      headers: auth,
      payload: {
        startDate: '2026-12-28',
        endDate: '2026-12-30',
        type: 'personal',
        reason: '家里有事需要回去处理三天',
      },
    });
    expect(created.statusCode).toBe(201);
    const id = (created.json() as { id: number }).id;

    const approve = await app.inject({
      method: 'POST',
      url: `/leave-requests/${id}/approve`,
      headers: auth,
    });
    expect(approve.statusCode).toBe(403);
    expect((approve.json() as { error: string }).error).toBe('forbidden');

    const back = await app.inject({ method: 'GET', url: `/leave-requests/${id}`, headers: auth });
    expect(back.statusCode).toBe(200);
    const row = back.json() as { status: string; approverId: number | null; approvedAt: string | null };
    expect(row.status).toBe('pending');
    expect(row.approverId).toBeNull();
    expect(row.approvedAt).toBeNull();
  });
});
