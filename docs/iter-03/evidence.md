# 迭代 2（iter-03）· 红证据与变异记录

> 本轮判据闸门由**宋文博**签字（`2027-01-02 16:33`）。实现见 `src/domain/leave-rules.ts`、`src/use-cases/leave.ts`、`src/app.ts`。
> 只贴命令原始输出与变异操作，不改写。

## 1 红：先写测试，看到失败

### 1.1 单元测试（先红）

`src/domain/leave-rules.ts` 尚未创建时，`tests/unit/leave-rules.test.ts` 整文件导入失败，0 个用例被执行（正常起手红）。

<!-- ev unit leave-rules.test.ts red 2026-01-02T16:26 -->
<!-- ev unit leave-rules.test.ts green 2026-01-02T16:34 -->

### 1.2 验收测试（先红）

命令：`pnpm exec vitest run`（此时 `POST /leave-requests` 只落库不校验、`GET /leave-requests` 还不存在）

```text
 FAIL  tests/submit-leave.test.ts > US-2 提交请假单 > AC-2.4 起止同日按 1 天受理（不是 0 也不是 2）@ac AC-2.4
AssertionError: expected 404 to be 200 // Object.is equality

- Expected
+ Received

- 200
+ 404

 ❯ myLeaves tests/submit-leave.test.ts:47:26
 ❯ tests/submit-leave.test.ts:88:18

 Test Files  2 failed | 2 passed (4)
      Tests  4 failed | 3 passed (7)
```

3 条通过的是迭代 1 的 AC-1.1/1.2/1.3——新测试没有破坏上一轮；4 条失败正是 AC-2.1~2.4。
失败原因是"规则没实现"（`days` 还是 0、支持入口 404），不是"表不存在"。

<!-- ev AC-2.1 red 2026-01-02T16:26 -->
<!-- ev AC-2.2 red 2026-01-02T16:26 -->
<!-- ev AC-2.3 red 2026-01-02T16:26 -->
<!-- ev AC-2.4 red 2026-01-02T16:26 -->

## 2 绿：实现后跑 `pnpm verify`

```text
$ pnpm check && pnpm lint && pnpm test
$ tsc --noEmit
$ tsc --noEmit --noUnusedLocals --noUnusedParameters
$ vitest run

 ✓ tests/unit/leave-rules.test.ts (5 tests) 5ms
 ✓ tests/approve-forbidden.test.ts (1 test) 692ms
 ✓ tests/submit-leave.test.ts (4 tests) 879ms
   ✓ US-2 提交请假单 (4)
     ✓ AC-2.1 提交 3 天事假被受理，落一条待审单且天数记 3 @ac AC-2.1 605ms
 ✓ tests/login.test.ts (2 tests) 909ms

 Test Files  4 passed (4)
      Tests  12 passed (12)
```

<!-- ev AC-2.1 green 2026-01-02T16:34 -->
<!-- ev AC-2.2 green 2026-01-02T16:34 -->
<!-- ev AC-2.3 green 2026-01-02T16:34 -->
<!-- ev AC-2.4 green 2026-01-02T16:34 -->

## 3 变异：证明"绿"不是断言太弱

### 变异 1 · 天数少算一天（`src/domain/leave-rules.ts`）

```diff
-  return Math.round((end - start) / MS_PER_DAY) + 1;
+  return Math.round((end - start) / MS_PER_DAY);
```

命令：`pnpm exec vitest run`

```text
 ❯ tests/unit/leave-rules.test.ts (5 tests | 4 failed) 10ms
 ❯ tests/submit-leave.test.ts (4 tests | 3 failed) 932ms
 FAIL  AC-2.1 … AssertionError: expected 2 to be 3
 FAIL  AC-2.3 … AssertionError: expected 201 to be 400
 FAIL  AC-2.4 … AssertionError: expected 400 to be 201
```

→ AC-2.1（3 天记成 2）、AC-2.4（同日记 0 天，连带被上限/倒置判断误伤）、AC-2.3 一起变红。

<!-- ev AC-2.1 mutation 2026-01-02T16:35 -->
<!-- ev AC-2.4 mutation 2026-01-02T16:35 -->

### 变异 2 · 上限从 7 改成 8（`LIMITS.maxDaysPerLeave`）

```diff
-  maxDaysPerLeave: 7,
+  maxDaysPerLeave: 8,
```

命令：`pnpm exec vitest run`

```text
 ❯ tests/submit-leave.test.ts (4 tests | 1 failed) 870ms
 FAIL  tests/submit-leave.test.ts > US-2 提交请假单 > AC-2.3 单次第 8 天被拒、提示上限 7 天且库里无新增
 Test Files  1 failed | 3 passed (4)
      Tests  1 failed | 11 passed (12)
```

→ 只有 AC-2.3 变红，说明这条断言确实钉住了"7 天"这个具体数字，不是只钉住"会拒绝"。

<!-- ev AC-2.3 mutation 2026-01-02T16:36 -->

> **一处判据自省**：闸门 A3 原本写的变异是"`days > 7` 改成 `days >= 7` 让 AC-2.3 变红"。
> 实测**不会**——改成 `>=` 时 8 天照样被拒，AC-2.3 仍绿，只有单元测试里"正好 7 天合格"那条变红。
> 所以真正能钉住 AC-2.3 的变异是"把上限改大"，已按实测记录在上面。

### 变异 3 · 先落库后校验（`src/use-cases/leave.ts`）

```diff
-  const check = validateRange(...); if (!check.ok) return ...
-  const row = repo.create({ ... days: check.days ... }); return { ok: true, row: await repo.save(row) };
+  const row = repo.create({ ... days: 0 ... }); const saved = await repo.save(row);
+  const check = validateRange(...); if (!check.ok) return ...
+  saved.days = check.days; return { ok: true, row: await repo.save(saved) };
```

命令：`pnpm exec vitest run tests/submit-leave.test.ts`

```text
 ❯ tests/submit-leave.test.ts (4 tests | 2 failed) 829ms
 FAIL  AC-2.2 … AssertionError: expected 1 to be +0
 FAIL  AC-2.3 … AssertionError: expected 1 to be +0
 Test Files  1 failed (1)
      Tests  2 failed | 2 passed (4)
```

→ 错误码仍然对，但"库里无新增"变红：这正是判据里特意加的第二个断言在起作用（只看状态码会漏）。

<!-- ev AC-2.2 mutation 2026-01-02T16:37 -->

> 三处变异都已改回原样，改回后重跑 `pnpm verify`：`Test Files 4 passed (4) / Tests 12 passed (12)`。

## 4 本轮的设计说明（给答辩指认用）

| 点 | 做法 | 为什么 |
|---|---|---|
| 天数计算 | `(UTC 结束日 − UTC 开始日) / 86400000 + 1` | 含首尾；按 UTC 零点解析纯日期字符串，避免本地时区把 23:59 算成次日 |
| 7 天上限 | `LIMITS.maxDaysPerLeave = 7` 单点配置 | PRD §4.3 是暂定值，辅导员给出书面口径后只改这一处 |
| 先判后写 | 用例内先 `validateRange` 再 `save()` | 校验失败时库里不能留行（AC-2.2/2.3 的第二个断言据此成立） |
| `GET /leave-requests` | 只返回本人名下全部单 | 本轮只作为"数得出来"的观察面；字段完整性与越权隔离留到迭代 4 的 AC-4.1/4.2 判 |
