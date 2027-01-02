import type { DataSource } from 'typeorm';
import { User, type Role } from '../entities/User';
import { hashPassword } from './password';

/** 账号由辅导员预先建好（PRD §6.1：不做注册），所以"库里已有学生 S"只能靠种子数据。 */
export interface SeedUser {
  stuNo: string;
  password: string;
  role: Role;
  name: string;
}

export async function seedUsers(ds: DataSource, list: SeedUser[]): Promise<void> {
  const repo = ds.getRepository(User);
  for (const item of list) {
    const exists = await repo.findOne({ where: { stuNo: item.stuNo } });
    if (exists) continue;
    await repo.save(
      repo.create({
        stuNo: item.stuNo,
        name: item.name,
        role: item.role,
        passwordHash: hashPassword(item.password),
      }),
    );
  }
}
