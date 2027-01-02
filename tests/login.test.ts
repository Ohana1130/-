import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { FastifyInstance } from 'fastify';

// AC-1.1 / AC-1.2 的验收测试：只走真实入口（createApp + inject），不 import src/infra 与 src/domain。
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

describe('US-1 登录与角色识别', () => {
  it('AC-1.1 学生用正确学号密码登录后被认为是学生，入口只有提交请假与我的请假 @ac AC-1.1', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { stuNo: '20230101', password: 'S@123456' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { token?: string; role?: string };
    expect(body.role).toBe('student');
    expect(typeof body.token).toBe('string');

    const me = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { authorization: `Bearer ${body.token}` },
    });
    expect(me.statusCode).toBe(200);
    const meBody = me.json() as { role: string; entries: string[] };
    expect(meBody.role).toBe('student');
    expect(meBody.entries).toEqual(['submit', 'mine']);
    expect(meBody.entries).not.toContain('approve');
  });

  it('AC-1.2 密码错误两次都被拒、不发凭据，且正确密码仍能登录 @ac AC-1.2', async () => {
    const wrong1 = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { stuNo: '20230101', password: 'wrong-pass' },
    });
    const wrong2 = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { stuNo: '20230101', password: 'wrong-pass' },
    });
    expect(wrong1.statusCode).toBe(401);
    expect(wrong2.statusCode).toBe(401);
    const wrongBody = wrong1.json() as { token?: string };
    expect(wrongBody.token).toBeUndefined();

    const noAuth = await app.inject({ method: 'GET', url: '/me' });
    expect(noAuth.statusCode).toBe(401);

    const ok = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { stuNo: '20230101', password: 'S@123456' },
    });
    expect(ok.statusCode).toBe(200);
  });
});
