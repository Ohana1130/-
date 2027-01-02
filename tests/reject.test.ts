import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-3.2：驳回必须写理由——空串与"只填空格"都算没填，且不能留下任何留痕。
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

describe('US-3 驳回必须写理由', () => {
  it('AC-3.2 驳回理由为空或只有空格被拒，单据仍待审且三个留痕字段为空 @ac AC-3.2', async () => {
    const student = await login('20230101', 'S@123456');
    const id = await submit(student);
    const counselor = await login('T1001', 'C@123456');
    const auth = { authorization: `Bearer ${counselor}` };

    for (const reason of ['', '   ']) {
      const res = await app.inject({
        method: 'POST',
        url: `/leave-requests/${id}/reject`,
        headers: auth,
        payload: { reason },
      });
      expect(res.statusCode).toBe(400);
      expect((res.json() as { error: string }).error).toBe('reason_required');
    }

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
    expect(row.status).toBe('pending');
    expect(row.approverId).toBeNull();
    expect(row.approvedAt).toBeNull();
    expect(row.rejectReason).toBeNull();
  });
});
