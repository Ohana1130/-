import type { DataSource } from 'typeorm';
import { User, type Role } from '../entities/User';
import { verifyPassword } from '../infra/password';
import { signSession } from '../infra/session';
import { entriesFor } from '../domain/entries';

export interface LoginResult {
  token: string;
  stuNo: string;
  name: string;
  role: Role;
  entries: string[];
}

/**
 * 登录用例：认账号 → 验口令 → 发会话。
 * 账号不存在与口令错误返回同一个 null（AC-1.2：不泄露"学号是否存在"）。
 */
export async function login(ds: DataSource, stuNo: string, password: string): Promise<LoginResult | null> {
  const repo = ds.getRepository(User);
  const user = await repo.findOne({ where: { stuNo } });
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return {
    token: signSession(user.id, user.role),
    stuNo: user.stuNo,
    name: user.name,
    role: user.role,
    entries: entriesFor(user.role),
  };
}
