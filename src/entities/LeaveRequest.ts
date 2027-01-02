import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'closed';

/**
 * 请假单：AC-1.3 的 Given 需要"库里有一张待审单"，因此本轮先落这条实体（只建表结构）。
 * 审批人 / 审批时间 / 驳回理由都放在同一张表里——PRD §8 明确不另建 ApprovalLog。
 */
@Entity('leave_requests')
export class LeaveRequest {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column('integer')
  studentId!: number;

  @Column('varchar', { length: 10 })
  startDate!: string;

  @Column('varchar', { length: 10 })
  endDate!: string;

  @Column('integer')
  days!: number;

  @Column('varchar', { length: 10 })
  type!: string;

  @Column('varchar', { length: 200 })
  reason!: string;

  @Column('varchar', { length: 10 })
  status!: LeaveStatus;

  @Column('integer', { nullable: true })
  approverId!: number | null;

  @Column('varchar', { length: 30, nullable: true })
  approvedAt!: string | null;

  @Column('varchar', { length: 100, nullable: true })
  rejectReason!: string | null;

  /** 销假时间：AC-5.1 要求"销假时间被记下"。仍在本表内，不新增第三张表（PRD §8）。 */
  @Column('varchar', { length: 30, nullable: true })
  closedAt!: string | null;

  @Column('varchar', { length: 30 })
  createdAt!: string;
}
