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
| iter-02 | | | | |
| iter-03 | | | | |
| iter-05 | | | | |
| iter-06 | | | | |

## 3. 一条请求怎么走（举一条 AC）

```
入口(app.ts / use-cases) → Zod 校验 → 领域规则(domain) → 仓储(infra) → 返回结果
                                 ↑ 拒绝在这里（错误码/退出码）
```

以 AC-?.? 为例：`tests/xxx.test.ts:行` → `src/use-cases/xxx.ts:行` → `src/domain/xxx.ts:行`

## 4. 关键文件说明（指认时点名用）

| 文件 | 一句话说明 | 为什么这么写（一句） |
|---|---|---|
| | | |
