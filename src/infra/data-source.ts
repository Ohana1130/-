import { DataSource } from 'typeorm';
import { User } from '../entities/User';
import { LeaveRequest } from '../entities/LeaveRequest';

/**
 * 全项目唯一的 DataSource 组装处：运行时与验收测试共用，保证两边表结构一致。
 * 每轮新增实体只改 entities 数组；表由 synchronize() 按实体类自动生成，不手写 DDL。
 */
export function createDataSource(database = ':memory:'): DataSource {
  return new DataSource({
    type: 'better-sqlite3',
    database,
    entities: [User, LeaveRequest],
    synchronize: true,
    dropSchema: false,
  });
}
