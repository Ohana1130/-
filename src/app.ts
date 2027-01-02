import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { createDataSource } from './infra/data-source';
import { seedUsers, type SeedUser } from './infra/seed';
import { readSession, type Session } from './infra/session';
import { login } from './use-cases/login';
import { approveLeave, createLeave, getLeave, listLeaves } from './use-cases/leave';
import { leaveCreateSchema, loginSchema } from './domain/schemas';
import { entriesFor } from './domain/entries';
import { User } from './entities/User';

export interface AppOptions {
  seedUsers?: SeedUser[];
}

/**
 * Web 形态入口：持有 DataSource，把 HTTP 请求翻成用例调用。
 * 这里不写业务规则——角色判断属于权限规则，只允许出现在本层的"入口守卫"，
 * 状态是否可变由 use-case 的条件更新保证。
 */
export async function createApp(database = ':memory:', options: AppOptions = {}): Promise<FastifyInstance> {
  const ds = createDataSource(database);
  await ds.initialize();
  if (options.seedUsers?.length) await seedUsers(ds, options.seedUsers);

  const app = Fastify();
  const users = ds.getRepository(User);

  const current = async (req: FastifyRequest, reply: FastifyReply): Promise<Session | null> => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
    const session = readSession(token);
    if (!session) {
      await reply.code(401).send({ error: 'unauthorized' });
      return null;
    }
    return session;
  };

  const invalid = (reply: FastifyReply, issues: string[]) =>
    reply.code(400).send({ error: 'invalid_input', issues });

  app.post('/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return invalid(reply, parsed.error.issues.map((i) => i.path.join('.')));
    const result = await login(ds, parsed.data.stuNo, parsed.data.password);
    if (!result) return reply.code(401).send({ error: 'invalid_credentials' });
    return reply.code(200).send(result);
  });

  app.get('/me', async (req, reply) => {
    const session = await current(req, reply);
    if (!session) return reply;
    const user = await users.findOne({ where: { id: session.uid } });
    if (!user) return reply.code(401).send({ error: 'unauthorized' });
    return reply.code(200).send({
      stuNo: user.stuNo,
      name: user.name,
      role: user.role,
      entries: entriesFor(user.role),
    });
  });

  app.post('/leave-requests', async (req, reply) => {
    const session = await current(req, reply);
    if (!session) return reply;
    if (session.role !== 'student') return reply.code(403).send({ error: 'forbidden' });
    const parsed = leaveCreateSchema.safeParse(req.body);
    if (!parsed.success) return invalid(reply, parsed.error.issues.map((i) => i.path.join('.')));
    const result = await createLeave(ds, session.uid, parsed.data);
    if (!result.ok) {
      if (result.code === 'over_limit') {
        return reply.code(400).send({ error: 'over_limit', limit: result.limit });
      }
      return reply.code(400).send({ error: 'invalid_range' });
    }
    return reply.code(201).send({ id: result.row.id, status: result.row.status, days: result.row.days });
  });

  app.get('/leave-requests', async (req, reply) => {
    const session = await current(req, reply);
    if (!session) return reply;
    if (session.role !== 'student') return reply.code(403).send({ error: 'forbidden' });
    const rows = await listLeaves(ds, session.uid);
    return reply.code(200).send(
      rows.map((row) => ({
        id: row.id,
        status: row.status,
        days: row.days,
        startDate: row.startDate,
        endDate: row.endDate,
        approverId: row.approverId,
        approvedAt: row.approvedAt,
        rejectReason: row.rejectReason,
      })),
    );
  });

  app.get('/leave-requests/:id', async (req, reply) => {
    const session = await current(req, reply);
    if (!session) return reply;
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) return invalid(reply, ['id']);
    const row = await getLeave(ds, id);
    if (!row) return reply.code(404).send({ error: 'not_found' });
    if (session.role !== 'counselor' && row.studentId !== session.uid) {
      return reply.code(403).send({ error: 'forbidden' });
    }
    return reply.code(200).send({
      id: row.id,
      status: row.status,
      approverId: row.approverId,
      approvedAt: row.approvedAt,
      rejectReason: row.rejectReason,
    });
  });

  app.post('/leave-requests/:id/approve', async (req, reply) => {
    const session = await current(req, reply);
    if (!session) return reply;
    // AC-1.3 的关键一行：学生没有审批权。删掉它 AC-1.3 必然变红（A3 变异靶点）。
    if (session.role !== 'counselor') return reply.code(403).send({ error: 'forbidden' });
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) return invalid(reply, ['id']);
    const outcome = await approveLeave(ds, id, session.uid);
    if (outcome === 'not_found') return reply.code(404).send({ error: 'not_found' });
    if (outcome === 'conflict') return reply.code(409).send({ error: 'already_decided' });
    return reply.code(200).send({ status: 'approved' });
  });

  app.addHook('onClose', async () => {
    await ds.destroy();
  });

  return app;
}
