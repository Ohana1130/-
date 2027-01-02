# SD-Training-G23 · 软件开发项目实训

> 第 **23** 组。仓库名统一为 `SD-Training-G23`，选题写在 GitHub 仓库的 Description 里。

## 组员

| 姓名 | 角色轮换 | GitHub |
|---|---|---|
| 万利鸿 | iter-02 / iter-05 判据岗，iter-03 / iter-06 集成岗 | Ohana1130 |
| 宋文博 | iter-03 / iter-06 判据岗，iter-02 / iter-05 集成岗 | 待填 |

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
node tools/ac-coverage.mjs --iter 5   # 某轮的 AC ↔ 测试 ↔ 红绿证据
```

## 当前进度（2027-01-02）

四轮 15 条 AC 全部签字、跑绿、变异验证过，`pnpm verify` = 13 files / 23 tests。

| 轮次 | 判据岗 | 覆盖的 AC | 这轮交付了什么 |
|---|---|---|---|
| iter-02 | 万利鸿 | 1.1 ~ 1.3 | 登录（角色入口 / 口令校验）、提交请假、审批入口的角色守卫 |
| iter-03 | 宋文博 | 2.1 ~ 2.4 | 天数含首尾、倒置区间、7 天上限、同日算 1 天（先判后写） |
| iter-05 | 万利鸿 | 3.1 ~ 3.4 | 批准留痕 + 审批人显示名、驳回必须写理由、并发只认一次、终态不可改 |
| iter-06 | 宋文博 | 4.1、4.2、5.1、5.2 | 我的请假（只看自己的）、越权隔离、待销假置顶、销假与"未到期不许销" |

砍掉的：AC-4.3（空列表）、AC-5.3（结束日当天边界）、AC-6.1（学期次数上限）——理由见《整体迭代计划》§3。

### 种子账号（测试与演示用）

| 角色 | 学号 / 工号 | 口令 | 姓名 |
|---|---|---|---|
| 学生 | `20230101` | `S@123456` | 万利鸿 |
| 辅导员 | `T1001` | `C@123456` | 辅导员C |
| 辅导员 | `T1002` | `D@123456` | 辅导员D |

口令由种子数据给定，本课不做首次强制改密（PRD §11 O4）。

### 一条完整业务流程怎么演示

服务层用 Fastify 的 `inject()` 直接跑，不需要起端口；演示与答辩按 `docs/defense/演示脚本.md` 走：
跑指定测试看绿 → 改一行看它变红 → 跑变异看判据抓不抓得住。

