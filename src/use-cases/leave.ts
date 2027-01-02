import type { DataSource } from 'typeorm';
import { LeaveRequest } from '../entities/LeaveRequest';
import { validateRange } from '../domain/leave-rules';

export interface CreateLeaveInput {
  startDate: string;
  endDate: string;
  type: 'personal' | 'sick';
  reason: string;
}

export type SubmitResult =
  | { ok: true; row: LeaveRequest }
  | { ok: false; code: 'invalid_range' }
  | { ok: false; code: 'over_limit'; limit: number };

/**
 * 提交用例：先校验区间（AC-2.2 倒置、AC-2.3 超上限），校验通过才落库。
 * 顺序是判据的一部分：**先判后写**，校验失败时库里不能留下任何行。
 */
export async function createLeave(ds: DataSource, studentId: number, input: CreateLeaveInput): Promise<SubmitResult> {
  const check = validateRange(input.startDate, input.endDate);
  if (!check.ok) {
    return check.code === 'over_limit' ? { ok: false, code: 'over_limit', limit: check.limit } : { ok: false, code: 'invalid_range' };
  }

  const repo = ds.getRepository(LeaveRequest);
  const row = repo.create({
    studentId,
    startDate: input.startDate,
    endDate: input.endDate,
    days: check.days,
    type: input.type,
    reason: input.reason,
    status: 'pending',
    approverId: null,
    approvedAt: null,
    rejectReason: null,
    createdAt: new Date().toISOString(),
  });
  return { ok: true, row: await repo.save(row) };
}

/** 学生名下全部单（本轮仅作为验收观察面；字段完整性与越权隔离在迭代 4 的 AC-4.1/4.2 才判）。 */
export async function listLeaves(ds: DataSource, studentId: number): Promise<LeaveRequest[]> {
  return ds.getRepository(LeaveRequest).find({ where: { studentId }, order: { id: 'ASC' } });
}

export async function getLeave(ds: DataSource, id: number): Promise<LeaveRequest | null> {
  return ds.getRepository(LeaveRequest).findOne({ where: { id } });
}

export type ApproveOutcome = 'approved' | 'not_found' | 'conflict';

/**
 * 审批（本轮只做到"能批"）：条件更新 `where status='pending'`，
 * 已终态的单不会被改——为迭代 3 的并发"只认一次"（AC-3.3）打底。
 */
export async function approveLeave(ds: DataSource, id: number, approverId: number): Promise<ApproveOutcome> {
  const repo = ds.getRepository(LeaveRequest);
  const exists = await repo.findOne({ where: { id } });
  if (!exists) return 'not_found';
  const result = await repo.update(
    { id, status: 'pending' },
    { status: 'approved', approverId, approvedAt: new Date().toISOString() },
  );
  if (!result.affected) return 'conflict';
  return 'approved';
}
