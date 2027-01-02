# 迭代 5（iter-05）· 证据：审批与并发只认一次

- 轮次：第 5 轮（半天 5）
- 判据岗：万利鸿（签字 2027-01-02T16:44，`docs/iter-05/gate.md`）
- 集成岗：宋文博
- 对应判据：AC-3.1、AC-3.2、AC-3.3、AC-3.4（PRD §6.3）

## 1. 红证据（先写测试，必须看到失败）

四条验收测试先落地、实现未动之前跑：

```
❯ tests/approve.test.ts (1 test | 1 failed)            → AssertionError: expected undefined to be '辅导员C'
❯ tests/reject.test.ts (1 test | 1 failed)             → AssertionError: expected 404 to be 400
❯ tests/concurrent-approve.test.ts (1 test | 1 failed) → AssertionError: expected undefined to be '辅导员C'
❯ tests/approve-terminal.test.ts (1 test | 1 failed)   → AssertionError: expected 404 to be 200
Test Files  4 failed (4)
     Tests  4 failed (4)
```

红的原因分两类，都对得上判据：

| 测试 | 红的方式 | 说明 |
|---|---|---|
| AC-3.1 | `approverName` 是 `undefined` | 详情响应只有 `approverId`，学生读不到"谁批的" |
| AC-3.2 | `/reject` 返回 404 | 驳回入口还不存在 |
| AC-3.3 | `approverName` 是 `undefined` | 同上，409 里也带不出人 |
| AC-3.4 | 驳回那一步先 404 | 入口缺失 |

单元测试 `tests/unit/approval.test.ts` 也先红（`../../src/domain/approval` 模块不存在，3 条全 fail）。

<!-- ev AC-3.1 red 2027-01-02T16:36 -->
<!-- ev AC-3.2 red 2027-01-02T16:36 -->
<!-- ev AC-3.3 red 2027-01-02T16:36 -->
<!-- ev AC-3.4 red 2027-01-02T16:36 -->
<!-- ev unit approval.test.ts red 2027-01-02T16:36 -->

## 2. 绿证据（实现后一次跑通）

```
pnpm verify
 Test Files  9 passed (9)
      Tests  19 passed (19)
```

`tsc --noEmit` 无输出（干净）。本轮新增/改动的实现：

| 文件 | 这轮加了什么 | 被哪条 AC 逼出来 |
|---|---|---|
| `src/domain/approval.ts` | `isRejectReasonFilled()`：非空且非纯空白才算填 | AC-3.2 |
| `src/use-cases/leave.ts` | `approveLeave` 改为条件更新 + 失败时回读终态；新增 `rejectLeave`、`leaveView`、`DecidedInfo` | AC-3.1/3.3/3.4 |
| `src/app.ts` | 新增 `POST /leave-requests/:id/reject`；详情/列表改用 `leaveView`；409 带 `approvedByName`/`approvedAt`/`status` | AC-3.1/3.2/3.3 |

<!-- ev AC-3.1 green 2027-01-02T16:52 -->
<!-- ev AC-3.2 green 2027-01-02T16:52 -->
<!-- ev AC-3.3 green 2027-01-02T16:52 -->
<!-- ev AC-3.4 green 2027-01-02T16:52 -->
<!-- ev unit approval.test.ts green 2027-01-02T16:52 -->

## 3. 变异（反向验证：把实现改坏，看测试抓不抓得住）

用脚本逐条改坏、跑一次、再改回，四条结果与 A3 预期一致：

| 变异 | 改坏什么 | 实测变红 | 预期 | 一致 |
|---|---|---|---|---|
| M1 | 条件更新去掉 `status='pending'`，只按 id 更新 | AC-3.3、AC-3.4 | AC-3.3、AC-3.4 | ✓ |
| M2 | 驳回理由校验两处都删（`app.ts` 入口 + `leave.ts` 用例） | AC-3.2 | AC-3.2 | ✓ |
| M3 | 批准只写 `status`，不写 `approverId`/`approvedAt` | AC-3.1、AC-3.3 | AC-3.1、AC-3.3 | ✓ |
| M4 | 409 只带错误码，不带 `approvedByName`/`approvedAt` | AC-3.3 | AC-3.3 | ✓ |

M1 的两种失败长相不同，正好把"并发"和"终态"分开：

```
AC-3.3 → AssertionError: expected [ 200, 200 ] to deeply equal [ 200, 409 ]
AC-3.4 → AssertionError: expected 200 to be 409
```

<!-- ev AC-3.1 mutation 2027-01-02T16:56 -->
<!-- ev AC-3.2 mutation 2027-01-02T16:56 -->
<!-- ev AC-3.3 mutation 2027-01-02T16:56 -->
<!-- ev AC-3.4 mutation 2027-01-02T16:56 -->

## 4. 判据自省（A3 写得对不对，实测说了算）

**A3 第二行写得不够狠。** 原文写"驳回入口去掉理由校验（空串也放行）→ AC-3.2 红"，但实际实现里理由判了两处：`app.ts` 的入口守卫一次、`leave.ts` 的 `rejectLeave` 一次（纯规则 `isRejectReasonFilled` 只有一份，两处调它）。只删入口那次，用例层照样拦住，测试**不会**红——第一次跑 M2 的结果就是"无红，4 passed"。

改成两处同删，AC-3.2 立刻红。结论：判据里"入口校验"和"用例校验"是双保险，反向验证必须同时拆，否则会误以为测试太弱。

**这条不修判据本身**（A3 是变异方法，方法写细一点更准就行，不必重签）；下一次起草时 A3 要写清"改动点位有几处"。

## 5. 设计说明（为什么这么做，而不是别的那样）

**① 并发为什么不用事务。**
先试过"事务里包住读-再-写"，两个请求都先读到 `pending`、再各自 `save`，SQLite 下两边都会写成功，AC-3.3 就是 `[200, 200]`（M1 实测）。真正挡住它的是让数据库裁决：`UPDATE ... WHERE id=? AND status='pending'`，然后看 `affected` 行数。谁拿到 `affected=1` 谁就赢，输的那个拿到 0，回读终态拿到"是谁批的"。

**② 驳回为什么不写 `approverId`/`approvedAt`。**
AC-3.4 要求"已驳回的单，审批人与时间仍为空"。这两列语义上属于"批准"这一次动作，驳回的唯一留痕是 `rejectReason` + `status='rejected'`。要让驳回也记人，得加 `rejecterId`/`rejectedAt`（两个新字段），那会撞上 PRD §8"核心实体 2 个、字段不冗余"的约束，本轮先不加，A2 已列为"多条审批历史/改判追溯没做"。

**③ `approverName` 为什么是 join 不落库。**
AC-3.1/3.3 判的是"学生读得到是谁批的"，`approverId=2` 机器判不出对错（2 是谁？）。显示名由 `leaveView` 每次 `findOne(User)` 取——不新增冗余列，守住两实体约束；代价是一张单多一次查询，本轮量级可接受。

**④ 双保险是有意的。**
理由校验在入口和用例各判一次，看着重复，但入口守卫负责给 400 错误码，用例负责保证"任何人直接调用例也拦得住"。纯规则只有 `isRejectReasonFilled` 一份，改规则只需改一处——这也是 M2 要两处同删才红的原因。

## 6. 技术风险与遗留

| 项 | 现状 | 影响 |
|---|---|---|
| 并发只在本进程内验证 | `Promise.all` 两个 `app.inject` 同一事件循环 | 多进程/多实例部署时，SQLite 的单文件锁仍然兜底，但没实测过；课程范围内不触发 |
| 409 只回"已批准/已驳回"，不含审批意见 | `status` 字段回了，`rejectReason` 没回 | 后到者看到"已被驳回"但看不到理由，体验缺口；A2 已声明本轮不做 |
| 驳回理由无长度上限 | PRD §4.3 写 1–100 字，本轮只判"非空" | 超长理由会入库；A2 已列明 |
| 已批准/已销假的 `closed` 态 | 本轮 `status` 只有四种值，`closed` 无人写入 | 销假在迭代 4（AC-5.1/5.2）才做 |
| A2b 建议 AC-3.5（已批准的单再批） | 判据岗勾了"是"，尚未回填 PRD | 下一轮起草时才用，本轮测试里 AC-3.4 只覆盖"已驳回" |
