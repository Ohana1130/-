import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type Role = 'student' | 'counselor';

/**
 * 账号表：AC-1.1 / AC-1.2 逼出来的唯一实体。
 * 账号由辅导员预先建好（PRD §6.1"被推翻的假设"：不做注册），因此没有注册入口，只有种子数据。
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column('varchar', { length: 20, unique: true })
  stuNo!: string;

  @Column('varchar', { length: 20 })
  name!: string;

  @Column('varchar', { length: 120 })
  passwordHash!: string;

  @Column('varchar', { length: 10 })
  role!: Role;
}
