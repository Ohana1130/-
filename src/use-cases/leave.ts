import type { DataSource } from 'typeorm';
import { LeaveRequest } from '../entities/LeaveRequest';

export interface CreateLeaveInput {
  startDate: string;
  endDate: string;
  type: 'personal' | 'sick';
  reason: string;
}

/**
 * 最小提交用例：只落一条「待审」单，作为 AC-1.3 的真实入口（Given 由真实入口造）。
 * 日期合法性、7 天上限、重叠、同日计 1 天等规则属于迭代 2 的 AC-2.x，本轮不实现。
 */
export async function createLeave(ds: DataSource, studentId: number, input: CreateLeaveInput): Promise<LeaveRequest> {
  const repo = ds.getRepository(LeaveRequest);
  const row = repo.create({
    studentId,
    startDate: input.startDate,
    endDate: input.endDate,
    days: 0,
    type: input.type,
    reason: input.reason,
    status: 'pending',
    approverId: null,
    approvedAt: null,
    rejectReason: null,
    createdAt: new Date().toISOString(),
  });
  return repo.save(row);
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
