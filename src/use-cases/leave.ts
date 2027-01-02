import type { DataSource } from 'typeorm';
import { LessThan } from 'typeorm';
import { LeaveRequest } from '../entities/LeaveRequest';
import { User } from '../entities/User';
import { validateRange } from '../domain/leave-rules';
import { isRejectReasonFilled } from '../domain/approval';
import { canClose, earliestCloseDate, shanghaiToday } from '../domain/close-rules';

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
    closedAt: null,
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

/**
 * 对外读模型：单表之外只加一个 `approverName`（join users 得来，不落库冗余列）。
 * AC-3.1/3.3 要学生侧"读得到是谁批的"，只靠 approverId 无法断言，所以显示名是判据的一部分。
 */
export interface LeaveView {
  id: number;
  studentId: number;
  startDate: string;
  endDate: string;
  days: number;
  type: string;
  reason: string;
  status: string;
  approverId: number | null;
  approverName: string | null;
  approvedAt: string | null;
  rejectReason: string | null;
  closedAt: string | null;
  /** 是否"该销假"：已批准且结束日期已过（AC-5.1 的置顶判据）。 */
  closable: boolean;
}

export async function leaveView(ds: DataSource, row: LeaveRequest): Promise<LeaveView> {
  let approverName: string | null = null;
  if (row.approverId) {
    const approver = await ds.getRepository(User).findOne({ where: { id: row.approverId } });
    approverName = approver?.name ?? null;
  }
  return {
    id: row.id,
    studentId: row.studentId,
    startDate: row.startDate,
    endDate: row.endDate,
    days: row.days,
    type: row.type,
    reason: row.reason,
    status: row.status,
    approverId: row.approverId,
    approverName,
    approvedAt: row.approvedAt,
    rejectReason: row.rejectReason,
    closedAt: row.closedAt,
    closable: canClose(row.status, row.endDate),
  };
}

/**
 * 学生侧"我的请假"：只查自己的单（AC-4.1/4.2 的隔离就靠这里的 studentId 条件），
 * 排序规则只有一条——**待销假置顶**，其余按 id 升序（AC-5.1）。
 */
export async function listLeaveViews(ds: DataSource, studentId: number): Promise<LeaveView[]> {
  const rows = await listLeaves(ds, studentId);
  const views = await Promise.all(rows.map((row) => leaveView(ds, row)));
  return views.sort((a, b) => Number(b.closable) - Number(a.closable) || a.id - b.id);
}

/** 终态冲突时要告诉后来者"已被谁、何时处理"——409 只给错误码等于让人干瞪眼。 */
export interface DecidedInfo {
  status: string;
  approvedByName: string | null;
  approvedAt: string | null;
}

export type ApproveOutcome =
  | { ok: true; status: 'approved' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'already_decided'; info: DecidedInfo };

/**
 * 审批：**条件更新** `where id=? and status='pending'`，用 affected 行数判胜负。
 *
 * 不用"读-再-写"：两个请求都读到 pending 再各自 save，两边都会写成功（真双写）。
 * 也不用事务包住读-再-写：SQLite 下同样挡不住两个已读到旧值的请求。
 * 只有把状态判定交给 UPDATE 的 WHERE 子句，数据库才替我们裁决"只认先到的一次"（AC-3.3/3.4）。
 */
export async function approveLeave(ds: DataSource, id: number, approverId: number): Promise<ApproveOutcome> {
  const repo = ds.getRepository(LeaveRequest);
  const result = await repo.update(
    { id, status: 'pending' },
    { status: 'approved', approverId, approvedAt: new Date().toISOString() },
  );
  if (result.affected) return { ok: true, status: 'approved' };

  const row = await repo.findOne({ where: { id } });
  if (!row) return { ok: false, code: 'not_found' };
  // 走到这里说明单存在但不是 pending：已批准 / 已驳回 / 已销假，全是终态
  const view = await leaveView(ds, row);
  return {
    ok: false,
    code: 'already_decided',
    info: { status: view.status, approvedByName: view.approverName, approvedAt: view.approvedAt },
  };
}

export type CloseOutcome =
  | { ok: true; status: 'closed' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'forbidden' }
  | { ok: false; code: 'not_yet_closable'; earliestCloseDate: string }
  | { ok: false; code: 'not_closable'; status: string };

/**
 * 销假：只有"已批准 + 结束日期已过 + 本人"才允许。
 *
 * 到期判定写在 UPDATE 的 WHERE 里（`endDate < 今天`），不做"先读后写"——
 * 与审批同一条原则：状态能不能变，由数据库那一句条件裁决（AC-5.1/5.2）。
 */
export async function closeLeave(ds: DataSource, id: number, studentId: number): Promise<CloseOutcome> {
  const repo = ds.getRepository(LeaveRequest);
  const row = await repo.findOne({ where: { id } });
  if (!row) return { ok: false, code: 'not_found' };
  // 越权销假：别人的单一律不认（A2b 建议的 AC-5.4，先按"拒绝"处理）
  if (row.studentId !== studentId) return { ok: false, code: 'forbidden' };
  // 未到期的 400 与状态的 409 分开：学生最需要知道的是"哪天能再来点"
  if (!canClose(row.status, row.endDate)) {
    if (row.status === 'approved') {
      return { ok: false, code: 'not_yet_closable', earliestCloseDate: earliestCloseDate(row.endDate) };
    }
    return { ok: false, code: 'not_closable', status: row.status };
  }

  const result = await repo.update(
    // `endDate < 今天`：日期是 ISO 串，字典序即时间序，LessThan 能直接用
    { id, studentId, status: 'approved', endDate: LessThan(shanghaiToday()) },
    { status: 'closed', closedAt: new Date().toISOString() },
  );
  if (!result.affected) return { ok: false, code: 'not_closable', status: row.status };
  return { ok: true, status: 'closed' };
}

export type RejectOutcome =
  | { ok: true; status: 'rejected' }
  | { ok: false; code: 'reason_required' }
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'already_decided'; info: DecidedInfo };

/**
 * 驳回：先判理由（纯规则在 domain/approval.ts），再条件更新。
 *
 * 只写 `status` 与 `rejectReason`，**不写 approverId/approvedAt**——AC-3.4 要求
 * 已驳回的单"审批人与时间仍为空"，那两列语义上只属于"批准"这一次动作。
 */
export async function rejectLeave(ds: DataSource, id: number, reason: string): Promise<RejectOutcome> {
  if (!isRejectReasonFilled(reason)) return { ok: false, code: 'reason_required' };

  const repo = ds.getRepository(LeaveRequest);
  const result = await repo.update({ id, status: 'pending' }, { status: 'rejected', rejectReason: reason });
  if (result.affected) return { ok: true, status: 'rejected' };

  const row = await repo.findOne({ where: { id } });
  if (!row) return { ok: false, code: 'not_found' };
  const view = await leaveView(ds, row);
  return {
    ok: false,
    code: 'already_decided',
    info: { status: view.status, approvedByName: view.approverName, approvedAt: view.approvedAt },
  };
}
