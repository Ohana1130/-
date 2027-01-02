import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

// AC-4.1：学生打开的"我的请假"是完整台账——三张单、状态与库一致、别人的单一条都不出现。
const SEED = [
  { stuNo: '20230101', password: 'S@123456', role: 'student' as const, name: '万利鸿' },
  { stuNo: '20230102', password: 'T@123456', role: 'student' as const, name: '同组同学' },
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

async function submit(token: string, reason: string): Promise<number> {
  const res = await app.inject({
    method: 'POST',
    url: '/leave-requests',
    headers: { authorization: `Bearer ${token}` },
    // 结束日期都在未来，避免与"待销假置顶"（AC-5.1）的排序规则混在一起判
    payload: { startDate: '2027-03-01', endDate: '2027-03-03', type: 'personal', reason },
  });
  expect(res.statusCode).toBe(201);
  return (res.json() as { id: number }).id;
}

describe('US-4 我的请假', () => {
  it('AC-4.1 学生看到自己名下三张单且状态与库一致，看不到他人任何单 @ac AC-4.1', async () => {
    const s = await login('20230101', 'S@123456');
    const t = await login('20230102', 'T@123456');
    const c = await login('T1001', 'C@123456');

    const pendingId = await submit(s, '待审那一张的请假事由');
    const approvedId = await submit(s, '已批准那一张的请假事由');
    const rejectedId = await submit(s, '已驳回那一张的请假事由');
    // 同学 T 也提交一张，它的存在只用来验证"S 的列表里不掺他的单"
    await submit(t, '别人的请假事由不许出现');

    expect(
      (await app.inject({ method: 'POST', url: `/leave-requests/${approvedId}/approve`, headers: { authorization: `Bearer ${c}` } })).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: `/leave-requests/${rejectedId}/reject`,
          headers: { authorization: `Bearer ${c}` },
          payload: { reason: '材料不全' },
        })
      ).statusCode,
    ).toBe(200);

    const res = await app.inject({ method: 'GET', url: '/leave-requests', headers: { authorization: `Bearer ${s}` } });
    expect(res.statusCode).toBe(200);
    const rows = res.json() as Array<Record<string, unknown>>;

    expect(rows.map((r) => r.id)).toEqual([pendingId, approvedId, rejectedId]);
    expect(rows.map((r) => r.status)).toEqual(['pending', 'approved', 'rejected']);
    // 看不到任何他人的单：三条都属于同一个学生，且他人那条的事由一个字都没出现
    // （不写 not.toContain(String(otherId))：那是对整个 JSON 做子串断言，时间戳里出现 "4" 就假红）
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.studentId === rows[0].studentId)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('别人的请假事由不许出现');
    // 字段完整性：列表要能当台账看，不是只有 id 与状态
    for (const r of rows) {
      expect(r.startDate).toBe('2027-03-01');
      expect(r.endDate).toBe('2027-03-03');
      expect(r.days).toBe(3);
      expect(r.type).toBe('personal');
      expect(typeof r.reason).toBe('string');
    }
  });
});
