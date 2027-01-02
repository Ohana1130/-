import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-4.2：越权不是"少给一个 403"，而是"对方的数据一个字都不许回来"。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: '20230102', password: 'T@123456', role: 'student' as const, name: '同组同学' },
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

describe('US-4 越权隔离', () => {
  it('AC-4.2 学生按单号访问他人单据被拒，响应里不含对方任何字段 @ac AC-4.2', async () => {
    const t = await login('20230102', 'T@123456');
    const create = await app.inject({
      method: 'POST',
      url: '/leave-requests',
      headers: { authorization: `Bearer ${t}` },
      payload: { startDate: '2027-04-01', endDate: '2027-04-02', type: 'sick', reason: '别人的病假事由' },
    });
    expect(create.statusCode).toBe(201);
    const otherId = (create.json() as { id: number }).id;

    const s = await login('20230101', 'S@123456');
    const res = await app.inject({ method: 'GET', url: `/leave-requests/${otherId}`, headers: { authorization: `Bearer ${s}` } });
    expect([403, 404]).toContain(res.statusCode);

    const body = JSON.stringify(res.json());
    expect(body).not.toContain('别人的病假事由');
    expect(body).not.toContain('2027-04-01');
    expect(body).not.toContain('2027-04-02');
    expect(body).not.toContain('sick');
    expect(body).not.toContain('同组同学');

    // 库里也没被动过：对方自己再查，仍是待审
    const own = await app.inject({ method: 'GET', url: `/leave-requests/${otherId}`, headers: { authorization: `Bearer ${t}` } });
    expect(own.statusCode).toBe(200);
    expect((own.json() as { status: string }).status).toBe('pending');
  });
});
