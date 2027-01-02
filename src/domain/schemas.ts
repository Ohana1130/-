import { z } from 'zod';

/** 外部输入的形状与格式只在这里声明；库里的字段形状以 src/entities 为准。 */
export const loginSchema = z.object({
  stuNo: z.string().trim().min(1).max(20),
  password: z.string().min(1).max(64),
});

export const leaveCreateSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.enum(['personal', 'sick']),
  reason: z.string().trim().min(2).max(200),
});
