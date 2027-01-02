import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Role } from '../entities/User';

/**
 * 会话凭据：HMAC 签名的自包含 token（不新增第三张会话表，符合 PRD §8"核心实体 2 个"）。
 * 密钥可被环境变量覆盖；课程本地运行用默认值即可。
 */
const SECRET = process.env.SESSION_SECRET ?? 'g23-course-local-secret';
const TTL_SECONDS = 12 * 60 * 60;

export interface Session {
  uid: number;
  role: Role;
  exp: number;
}

function sign(body: string): string {
  return createHmac('sha256', SECRET).update(body).digest('base64url');
}

export function signSession(uid: number, role: Role, now = Date.now()): string {
  const payload: Session = { uid, role, exp: Math.floor(now / 1000) + TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readSession(token: string | undefined, now = Date.now()): Session | null {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Session;
    if (!payload || typeof payload.uid !== 'number') return null;
    if (!payload.exp || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
