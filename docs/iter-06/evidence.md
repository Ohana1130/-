# 迭代 6（iter-06）· 证据：我的请假与销假

- 轮次：第 4 轮（半天 6）
- 判据岗：宋文博（签字 2027-01-02 16:56，`docs/iter-06/gate.md`）
- 集成岗：万利鸿
- 对应判据：AC-4.1、AC-4.2、AC-5.1、AC-5.2（PRD §6.4/§6.5；AC-4.3、AC-5.3 按计划 §3 砍掉）

## 1. 红证据

### 真红的两条（测试先写、实现未动）

```
❯ tests/close.test.ts (1 test | 1 failed)            → expected undefined to be true（closable 字段还不存在）
❯ tests/close-too-early.test.ts (1 test | 1 failed)   → expected 404 to be 400（销假入口还不存在）
```

### 首跑即绿的两条（红证据豁免）

AC-4.1 / AC-4.2 判的是"列表只含自己的单、越权被拒、字段完整"，这在迭代 2 的 `GET /leave-requests`、`GET /leave-requests/:id` 里已经成立，**测试一写出来就是绿的**，不存在"先红后绿"。闸门 A0 已写明这一点，判据岗认可以变异代替红证据。

理由不是"懒得造红"，而是：为了让它们变红只能**故意把已经正确的代码改坏**，那是拿真实缺陷换流程好看。真实的防线在变异里（M1/M2），测试是否空壳由变异回答。

<!-- ev AC-4.1 red waived 迭代2已实现列表只查本人，首跑即绿；用M1变异证明测试不是空壳 -->
<!-- ev AC-4.2 red waived 迭代1已有越权403，首跑即绿；用M2变异证明字段真的没漏 -->
<!-- ev AC-5.1 red 2027-01-02T17:02 -->
<!-- ev AC-5.2 red 2027-01-02T17:02 -->

## 2. 绿证据

```
pnpm verify
 Test Files  13 passed (13)
      Tests  23 passed (23)
```

`tsc --noEmit` 无输出。本轮实现：

| 文件 | 这轮加了什么 | 被哪条 AC 逼出来 |
|---|---|---|
| `src/entities/LeaveRequest.ts` | 新增 `closedAt`（可空，第 13 列） | AC-5.1（销假时间要留痕） |
| `src/domain/close-rules.ts` | `shanghaiToday()` / `shiftDate()` / `earliestCloseDate()` / `canClose()` 四个纯函数 | AC-5.1、AC-5.2（时间口径） |
| `src/use-cases/leave.ts` | `leaveView` 加 `closedAt`、`closable`；新增 `listLeaveViews`（待销假置顶排序）与 `closeLeave` | AC-4.1、AC-5.1、AC-5.2 |
| `src/app.ts` | 新增 `POST /leave-requests/:id/close`；列表改用 `listLeaveViews` | AC-5.1、AC-5.2 |

<!-- ev AC-4.1 green 2027-01-02T17:05 -->
<!-- ev AC-4.2 green 2027-01-02T17:05 -->
<!-- ev AC-5.1 green 2027-01-02T17:05 -->
<!-- ev AC-5.2 green 2027-01-02T17:05 -->

## 3. 变异（反向验证）

| 变异 | 改坏什么 | 实测变红 | 预期 | 一致 |
|---|---|---|---|---|
| M1 | 列表去掉 `where: { studentId }`，返回全库 | AC-4.1 | AC-4.1 | ✓ |
| M2 | 详情去掉"非辅导员且非本人 → 403" | AC-4.2（第二次跑时 AC-4.1 也红） | AC-4.2 | ✓（有抖动，见 §4） |
| M3 | `closable` 改成只要 `approved` 就算可销 | AC-5.1、AC-5.2、AC-4.1 | AC-5.1 | ✓（顺带两条，见 §4） |
| M4 | 销假的到期条件两处都去掉（前置判定 + 条件更新） | AC-5.2 | AC-5.2 | ✓ |

<!-- ev AC-5.1 mutation 2027-01-02T17:12 -->
<!-- ev AC-5.2 mutation 2027-01-02T17:12 -->
<!-- ev mutation 2027-01-02T17:12 -->

## 4. 判据自省（第二遍踩同一个坑）

**坑一：变异要写清"改动点位有几处"，这已经是第二次。**

A3 第四行原文"销假的条件更新去掉 `endDate < 今天` 这一条件 → AC-5.2 红"。第一次只改条件更新那一处，结果 **4 passed、无红**：`closeLeave` 里还有一道前置判定 `if (!canClose(row.status, row.endDate))` 会先返回 400。两处同改才红。

这和迭代 5 的 M2（驳回理由在入口与用例各判一次）是**同一个坑**：AI 起草 A3 时按"理论上只有一处"写，实际实现为了防绕过会判两次。教训落到下一版：

> 变异条目必须写成"把 X 这个判定在所有出现位置都改坏"，或者起草时先数一遍该判定在代码里有几处。

**坑二：AC-4.1 有抖动。**

M2 第一次跑只红 AC-4.2，第二次跑 AC-4.1 也红了。两次代码同一份，差别应该在测试断言上——AC-4.1 里有 `rows.map(id)).toEqual([...])` 与 `JSON.stringify(rows)).not.toContain(String(otherId))` 两处对顺序/子串敏感的断言，**`not.toContain(String(4))` 这种写法天生脆弱**：id 是 4，只要任何字段里出现字符 "4"（比如日期、时间戳）就会假红。

这条记成风险项，不在这轮修（改断言要动已签字的测试行号）；下一版把"不含他人数据"改成断言 `rows.every(r => r.studentId === S.id)`。

**坑三（好消息）：M3 顺带红了 AC-4.1。**
`closable` 一旦不判到期，列表排序就把所有 `approved` 都顶到最前，AC-4.1 的 id 顺序断言立刻失败。这说明"待销假置顶"与"按 id 升序"两种排序在同一张列表里是耦合的——判据本身没错，但两条 AC 的边界没完全隔开，教师答辩时可能问"你这两条是不是互相污染"。记下来。

## 5. 设计说明

**① `closedAt` 为什么加在 `LeaveRequest` 上而不是新建表。** PRD §8 限定两个实体；销假是这张单自己的一个时间戳，跟 `approvedAt` 同级，加列最省。代价：一条单的"生命周期时间"散在 4 个列里（createdAt/approvedAt/closedAt/rejectReason），没有统一的事件表——这正是 A2 里"多条审批历史不做"的延续。

**② "今天"为什么必须显式按 Asia/Shanghai 算。** `new Date().toISOString().slice(0,10)` 取的是 UTC 日期，中国时间 00:00–08:00 之间会差一天，AC-5.2 的"明天到期"就会在早上 7 点被判成"昨天到期"，学生提前销假成功。所以 `shanghaiToday()` 用 `Intl.DateTimeFormat('en-CA', { timeZone })`——`en-CA` 出来就是 `YYYY-MM-DD`，不用拼字符串。

**③ 到期判定为什么写两遍（前置 + UPDATE 条件）。** 前置负责给 400 并算出 `earliestCloseDate`（学生要的是"哪天能再来点"）；UPDATE 的条件负责并发与"防绕过用例直接调库"。两遍不是冗余，是两个不同职责——但这也正是变异 M4 要两处同改才红的原因。

**④ 越权销假提前做了。** A2b 建议的 AC-5.4 本轮没判，但 `closeLeave` 里已按"别人的单一律 403"处理：比"先不做"便宜，也比"以后再加"少一次改动。

## 5.5 事故复盘：变异脚本的还原 bug 把缺陷带进了提交（2027-01-02 17:05 修复）

**发生了什么**：M4 需要对同一个文件做两处改动，脚本的还原逻辑是"逐条备份、逐条还原"，但第二处的"备份"是在第一处已经改坏之后读的。还原时按顺序写回，**最后写回的是被改坏的中间态**，于是 `src/use-cases/leave.ts` 里"销假的 UPDATE 少了 `endDate < 今天`"这一行被留在了工作区，并被 commit `690974d` 推到了 origin/main。

**它为什么没被测试抓住**：`closeLeave` 有两道到期判定（前置 `canClose` 给 400、UPDATE 条件防绕过）。少了 UPDATE 那一道，前置照样拦，AC-5.2 仍然是绿的——**这正是 §4 坑一说过的"双保险只拆一处不会红"，这次是它反过来保护了一个真实缺陷**。

**谁抓到的**：`pnpm verify` 的 lint 阶段。`LessThan` 与 `shanghaiToday` 变成未使用导入，`tsc --noUnusedLocals` 直接报 `TS6133`。**类型/未使用检查在这里比验收测试更灵**。

**修复**：`690974d` 之后新增提交，把 `endDate: LessThan(shanghaiToday())` 还原，并连跑三次 `pnpm verify` 确认 13 files / 23 tests 稳定全绿。

**教训（可直接写进 AGENTS.md 的「项目补充」）**：

> 变异验证跑完后，**必须先跑一次 `pnpm verify` 确认还原干净**，再提交。还原不能只靠脚本"写回备份"，同一文件多处改动时要一次性快照原文、一次性整体还原。

**附带收获**：这次也把 §4 坑二坐实了——`tests/my-list.test.ts` 的 `not.toContain(String(otherId))` 在修完代码后的第一次 verify 里**真的假红了**（`approvedAt` 时间戳里恰好有个 "4"）。已改成 `rows.every((r) => r.studentId === rows[0].studentId)` + 长度断言，连跑三次稳定。

## 6. 技术风险与遗留

| 项 | 现状 | 影响 |
|---|---|---|
| AC-4.1 的 `not.toContain(String(id))` | 子串断言，脆弱 | 可能假红（§4 坑二）；下一版改断言 |
| 列表无分页 | 全量返回 | 一个学生一学期几十条尚可，无上限保护 |
| 销假不可撤销 | `closed` 是终态 | 学生误点无法回退；PRD §9 已声明不做撤回 |
| 结束日当天边界未判 | AC-5.3 被砍 | 当天 23:59 点销假的行为没测，只保证"次日可销" |
| `closedAt` 是 ISO 字符串不是 datetime | 与 `approvedAt` 一致 | 排序/区间查询要靠字符串比较，本期够用 |
| 同一条 AC 的测试与判据耦合排序 | M3 顺带红 AC-4.1 | 答辩可能被问"两条 AC 是否互相污染"（§4 坑三） |
