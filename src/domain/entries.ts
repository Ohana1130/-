import type { Role } from '../entities/User';

/**
 * "登录后被认出是哪种角色"的可观察结果：角色决定能用哪些入口。
 * 纯规则，不碰 IO——AC-1.1 的 Then 直接断言这里给出的清单。
 */
export const ENTRIES = {
  student: ['submit', 'mine'],
  counselor: ['pending', 'approve'],
} as const;

export function entriesFor(role: Role): string[] {
  return [...ENTRIES[role]];
}
