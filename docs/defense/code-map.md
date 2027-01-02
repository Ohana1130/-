# 代码导览图（半天 8 指认用）

> 一张图 + 关键文件说明。**含逐轮增量的实体类清单、自动生成的表结构、`DataSource` 配置。**
> 不另交设计文档（见 `templates/项目骨架与数据设计指南.md`）。
> 主写：宋文博 ｜ 复核：万利鸿（每轮增量是否与当轮 `gate.md` 对得上）

## 1. 目录分层

```
src/
  entities/     实体类（@Entity/@Column，TypeORM Code First，逐轮长出来）
  domain/       领域规则（状态机、权限、额度计算——不碰 IO）
  use-cases/    用例入口（一场景一函数，测试从这里进）
  infra/        DataSource、仓储、外部适配
  app.ts        入口（Web: Fastify 实例 / 本地: CLI）
tests/
  unit/         单元测试（可直接 import 内部模块）
  *.test.ts     验收测试（一条 AC 一文件，文件头标 @ac AC-n.m）
```

当前实际文件（iter-02 结束时的状态）：

```
src/
  app.ts                        Fastify 入口与路由守卫
  entities/User.ts              账号（学号唯一 + 口令哈希 + 角色）
  entities/LeaveRequest.ts      请假单（状态 + 审批留痕字段）
  domain/entries.ts             角色 → 可用入口（纯规则）
  domain/leave-rules.ts         天数（含首尾）与 7 天上限校验（纯规则，LIMITS 单点配置）
  domain/schemas.ts             Zod 输入 schema（登录 / 提交请假）
  use-cases/login.ts            认账号 → 验口令 → 发会话
  use-cases/leave.ts            提交（先判后写）/ 本人列表 / 读单 / 审批（条件更新）
  infra/data-source.ts          createDataSource()：唯一组装处
  infra/password.ts             scrypt 哈希与校验
  infra/session.ts              HMAC 自包含 token（不新增会话表）
  infra/seed.ts                 种子账号（口令哈希后落库）
tests/
  login.test.ts                 AC-1.1、AC-1.2
  approve-forbidden.test.ts     AC-1.3
  submit-leave.test.ts          AC-2.1 ~ AC-2.4
  unit/leave-rules.test.ts      天数与上限的单元测试（先红后绿）
```

## 2. DataSource 与表结构

| 项 | 值 |
|---|---|
| 驱动 | `better-sqlite3` |
| 配置 | `synchronize: true`（实体类 → 表，随轮次自动加列） |
| 测试库 | `:memory:`（真库，不 mock 仓储） |
| 位置 | `src/infra/data-source.ts` |

表结构（每轮签字后由实体类生成，运行 `pnpm tsx scripts/print-schema.ts` 或从 `sqlite_master` 导出）：

| 轮次 | 实体类 | 表 | 关键字段 | 对应 AC |
|---|---|---|---|---|
| iter-02 | `User` | `users` | `stuNo`（唯一）、`passwordHash`、`role` | AC-1.1、AC-1.2 |
| iter-02 | `LeaveRequest` | `leave_requests` | `studentId`、`startDate`/`endDate`、`status`、`approverId`、`approvedAt`、`rejectReason` | AC-1.3（Given 需要一张待审单；留痕字段供读回断言） |
| iter-03 | 无新增实体（沿用 `LeaveRequest`，`days` 开始存真值） | — | `days` 含首尾计算；上限 `LIMITS.maxDaysPerLeave = 7` | AC-2.1、AC-2.2、AC-2.3、AC-2.4 |
| iter-05 | | | | |
| iter-06 | | | | |

## 3. 一条请求怎么走（举一条 AC）

```
入口(app.ts / use-cases) → Zod 校验 → 领域规则(domain) → 仓储(infra) → 返回结果
                                 ↑ 拒绝在这里（错误码/退出码）
```

以 AC-1.3 为例：`tests/approve-forbidden.test.ts:24` → `src/app.ts`（`POST /leave-requests/:id/approve` 的角色守卫）→ `src/use-cases/leave.ts`（`approveLeave` 的条件更新）

## 4. 关键文件说明（指认时点名用）

| 文件 | 一句话说明 | 为什么这么写（一句） |
|---|---|---|
| `src/infra/data-source.ts` | 全项目唯一组装 `DataSource` 的地方，`synchronize: true` 按实体类自动建表 | 运行时与测试共用同一处，保证两边表结构一致，不手写 DDL |
| `src/entities/User.ts` | 账号表：学号唯一 + 口令哈希 + 角色 | 不做注册（PRD §6.1），账号靠种子数据，`stuNo` 唯一防重号 |
| `src/entities/LeaveRequest.ts` | 请假单与审批留痕字段同表 | PRD §8 明确不另建 `ApprovalLog`，留痕并进单子 |
| `src/infra/session.ts` | HMAC 自包含 token，不落库 | 会话若单独建表就违反"核心实体 2 个"的规模约束 |
| `src/infra/password.ts` | scrypt + 每条独立盐，库只存 `盐:哈希` | AC-1.2 要求错误密码被拒，前提是库里没有明文可比 |
| `src/domain/entries.ts` | 角色 → 可用入口清单 | AC-1.1 的 Then 断言"入口只有两项"，规则要能被直接读出来 |
| `src/app.ts` | 路由 + 入口守卫（401/403），不含业务规则 | 越权判据（AC-1.3）必须在一个固定位置拦得住，变异验证才好指认 |
| `src/use-cases/leave.ts` | 提交落库、读单、条件更新审批 | `where status='pending'` 是迭代 3 并发"只认一次"的地基 |
