# SD-Training-G23 · 软件开发项目实训

> 第 **23** 组。仓库名统一为 `SD-Training-G23`，选题写在 GitHub 仓库的 Description 里。

## 组员

| 姓名 | 角色轮换 | GitHub |
|---|---|---|
| 万利鸿 | 判据岗 / 集成岗 轮换 | 待填 |
| 宋文博 | 判据岗 / 集成岗 轮换 | 待填 |

分工细则见 [`docs/分工.md`](docs/分工.md)。

## 选题

- **题目**：面向院系的学生请假与销假审批工具——设计与实现
- **目标**：让辅导员不用再翻微信群确认"谁请了假、批没批、销没销"；让学生一眼看到单子卡在哪一步、什么时候必须销假
- **主线**：提交 → 待审 → 批准/驳回 → 已批准 → 销假 → 已销假（四个状态：待审 / 已批准 / 已驳回 / 已销假）
- **形态**：Web 服务（Fastify，测试用 `inject()`）——定了不改
- **不做**：证明材料附件、消息推送、多级审批与多院系隔离（代价见 `docs/选题说明.md` §3）

## 技术栈（课程固定，不选型）

TypeScript / Node 22 ｜ pnpm ｜ Zod ｜ Vitest ｜ SQLite（better-sqlite3）｜ TypeORM（Code First）｜ `pnpm verify` 门禁

## 目录

```
tools/            课程工具（gate-check / approve / ac-coverage / spot-check / publish …）
templates/        课程模板（PRD / 闸门 / 验收记录 / 互验 / retro / 骨架指南 …）
docs/grill/       盘问记录（/topic /needs 自动落盘）
docs/iter-NN/     每轮：gate / evidence / acceptance-record / peer-review / retro
docs/trace/       iter-N.jsonl 编码轨迹
docs/defense/     演示脚本、代码导览图、答辩前置单
src/              实现（签字后才准写）
tests/unit/       单元测试
agent-notes.md    每人每轮三行自述
AGENTS.md         所有 agent 共用的规则
```

## 怎么跑

```bash
pnpm install
pnpm verify                  # 类型 + lint + 全部测试
node tools/gate-check.mjs    # 签字是否有效
node tools/plan-check.mjs    # PRD ↔ 计划
```
