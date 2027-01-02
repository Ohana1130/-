# 迭代 1（iter-02）· 红证据与变异记录

> 只贴命令的原始输出与变异操作，不改写。实现代码见 `src/app.ts`、`src/use-cases/`、`src/entities/`。

## 1 红：先写测试，看到失败

命令：`pnpm exec vitest run`（此时 `src/app.ts` 只有 501 占位路由，业务规则未实现）

```text
 FAIL  tests/login.test.ts > US-1 登录与角色识别 > AC-1.1 学生用正确学号密码登录后被认为是学生，入口只有提交请假与我的请假 @ac AC-1.1
AssertionError: expected 501 to be 200 // Object.is equality

- Expected
+ Received

- 200
+ 501

 ❯ tests/login.test.ts:28:28

 FAIL  tests/login.test.ts > US-1 登录与角色识别 > AC-1.2 密码错误两次都被拒、不发凭据，且正确密码仍能登录 @ac AC-1.2
AssertionError: expected 501 to be 401 // Object.is equality

 ❯ tests/login.test.ts:56:31

 FAIL  tests/approve-forbidden.test.ts > US-1 越权：学生不能审批 > AC-1.3 学生对自己的待审单发起批准被拒、状态仍待审、审批人与审批时间为空 @ac AC-1.3
AssertionError: expected 501 to be 201 // Object.is equality

 Test Files  2 failed (2)
      Tests  3 failed (3)
```

<!-- ev AC-1.1 red 2026-01-02T16:20 -->
<!-- ev AC-1.2 red 2026-01-02T16:20 -->
<!-- ev AC-1.3 red 2026-01-02T16:20 -->

> 这一轮的红不是"模块找不到"或"表不存在"：`createApp()` 已经把 `users` / `leave_requests` 两张表按实体类自动建好、种子账号也进了库，
> 失败点全是"业务规则没实现"（501）。测试自己造 Given 也走真实入口（登录 → `POST /leave-requests`）。

## 2 绿：实现后跑 `pnpm verify`

命令：`pnpm verify`

```text
$ pnpm check && pnpm lint && pnpm test
$ tsc --noEmit
$ tsc --noEmit --noUnusedLocals --noUnusedParameters
$ vitest run

 RUN  v5.1.2 C:/Users/万利鸿/Doubao/chats/2026-12-31/new-chat/SD-Training-G23

 ✓ tests/approve-forbidden.test.ts (1 test) 719ms
   ✓ US-1 越权：学生不能审批 (1)
     ✓ AC-1.3 学生对自己的待审单发起批准被拒、状态仍待审、审批人与审批时间为空 @ac AC-1.3 718ms
 ✓ tests/login.test.ts (2 tests) 931ms
   ✓ US-1 登录与角色识别 (2)
     ✓ AC-1.1 学生用正确学号密码登录后被认为是学生，入口只有提交请假与我的请假 @ac AC-1.1 718ms

 Test Files  2 passed (2)
      Tests  3 passed (3)
```

<!-- ev AC-1.1 green 2026-01-02T16:20 -->
<!-- ev AC-1.2 green 2026-01-02T16:20 -->
<!-- ev AC-1.3 green 2026-01-02T16:20 -->

## 3 变异：证明"绿"不是断言太弱

### 变异 1 · AC-1.3

把 `src/app.ts` 审批路由的入口守卫改成恒假（等价于删掉学生不能审批这条规则）：

```diff
-    if (session.role !== 'counselor') return reply.code(403).send({ error: 'forbidden' });
+    if (false && session.role !== 'counselor') return reply.code(403).send({ error: 'forbidden' });
```

命令：`pnpm exec vitest run tests/approve-forbidden.test.ts`

```text
 ❯ tests/approve-forbidden.test.ts:51:32
     51|     expect(approve.statusCode).toBe(403);
       |                                ^
 Test Files  1 failed (1)
      Tests  1 failed (1)
```

→ AC-1.3 如期变红（学生拿到了审批的有效请求路径，状态被改）。

<!-- ev AC-1.3 mutation 2026-01-02T16:21 -->

### 变异 2 · AC-1.2

把 `src/use-cases/login.ts` 的口令校验改成恒真（等价于不校验密码）：

```diff
-  if (!verifyPassword(password, user.passwordHash)) return null;
+  if (false && !verifyPassword(password, user.passwordHash)) return null;
```

命令：`pnpm exec vitest run tests/login.test.ts`

```text
 ❯ tests/login.test.ts:56:31
     56|     expect(wrong1.statusCode).toBe(401);
       |                               ^
 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
```

→ AC-1.2 如期变红（错误密码也拿到了凭据），AC-1.1 仍绿（正确密码本来就该过）——说明断言各自独立。

<!-- ev AC-1.2 mutation 2026-01-02T16:21 -->

> 两处变异都已改回原样，改回后重跑 `pnpm verify` 全绿（见提交前最后一次输出）。

## 4 本轮顺带清了的技术风险

| 风险 | 结论 |
|---|---|
| Vitest 5 是否认 `experimentalDecorators` | 认，但只对 tsconfig `include` 覆盖的文件生效；验收测试必须放 `tests/` |
| TypeORM 1.x + better-sqlite3 在建表时是否需要 `emitDecoratorMetadata` / `reflect-metadata` | 不需要：列类型全部显式写，`synchronize()` 正常建表 |
| 会话是否需要第三张表 | 不需要：HMAC 自包含 token（`src/infra/session.ts`），符合 PRD §8 的两实体约束 |
| 种子数据怎么进库 | `createApp(database, { seedUsers })`，口令在 infra 层用 scrypt 哈希后才落库，库里无明文 |
