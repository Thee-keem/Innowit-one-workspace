import { Router, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { authenticateToken, AuthenticatedRequest, authorize, UserRole } from '../middleware/auth';
import { validateBody, validateParams, validateQuery } from '../middleware/validation';
import { asyncHandler, AppError } from '../middleware/errorHandler';

const router = Router();

const createTaskSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  description: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).default('PENDING'),
  dueDate: z.string().datetime().optional().nullable(),
  // DEF-010: the CRM client (`apiClient.createTask`) sends `dueAt`. Accepting the
  // alias here keeps the wire contract working instead of silently dropping the
  // due date through zod's unknown-key stripping.
  dueAt: z.string().datetime().optional().nullable(),
  assignedToId: z.string().uuid('Invalid assignee ID'),
  customerId: z.string().uuid().optional().nullable(),
  dealId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  salesOrderId: z.string().uuid().optional().nullable(),
  reminderAt: z.string().datetime().optional().nullable(),
});

const updateTaskSchema = createTaskSchema.partial();

const taskParamsSchema = z.object({
  id: z.string().uuid('Invalid task ID'),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().optional(),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assignedToId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  salesOrderId: z.string().uuid().optional(),
  overdue: z.coerce.boolean().optional(),
  dueBefore: z.string().datetime().optional(),
  dueAfter: z.string().datetime().optional(),
});

const managerRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'SALES_MANAGER', 'HR_MANAGER', 'PROJECT_MANAGER'];

const taskInclude = {
  assignedTo: { select: { id: true, fullName: true, email: true } },
  customer: { select: { id: true, name: true, customerCode: true } },
  deal: { select: { id: true, title: true, stage: true } },
} as const;

/**
 * DEF-010: the tenant key for a task is `Task.organizationId` (denormalized,
 * required, indexed). The previous implementation derived it from
 * `task.customer?.organizationId || task.deal?.customer.organizationId`, which
 *   - returned `undefined` for tasks with no customer and no deal (=> 403 on a
 *     task the caller legitimately owns), and
 *   - threw a null-property TypeError when a deal existed but its customer
 *     relation did not resolve.
 * The customer/deal relations are now only a fallback, and every hop is
 * null-safe.
 */
function resolveTaskOrganizationId(task: {
  organizationId?: string | null;
  customer?: { organizationId?: string | null } | null;
  deal?: { customer?: { organizationId?: string | null } | null } | null;
}): string | null {
  const fromCustomer = task.customer ? task.customer.organizationId ?? null : null;
  const fromDeal = task.deal && task.deal.customer ? task.deal.customer.organizationId ?? null : null;
  return task.organizationId ?? fromCustomer ?? fromDeal ?? null;
}

/**
 * DEF-010: normalize the `dueAt` alias onto `dueDate` and drop keys that are not
 * columns, so `prisma.task.create/update` never receives an unknown argument.
 */
function normalizeTaskTimestamps(data: Record<string, any>): Record<string, any> {
  const normalized: Record<string, any> = { ...data };
  if (normalized.dueDate === undefined && normalized.dueAt !== undefined) {
    normalized.dueDate = normalized.dueAt;
  }
  delete normalized.dueAt;
  if (typeof normalized.dueDate === 'string') {
    normalized.dueDate = new Date(normalized.dueDate);
  }
  return normalized;
}

// GET /api/tasks
router.get('/', authenticateToken, validateQuery(listQuerySchema), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { page, limit, search, status, priority, assignedToId, customerId, dealId, projectId, salesOrderId, overdue, dueBefore, dueAfter } = req.query as any;
  const skip = (page - 1) * limit;

  // Tenant scope by the denormalized `organizationId` column. The previous
  // relation-only OR filter hid every task that had neither a customer nor a
  // deal, and it also overwrote the `search` OR clause below.
  const where: any = { organizationId: req.user!.organizationId };

  // Non-managers can only see their own tasks
  if (!managerRoles.includes(req.user!.role)) {
    where.assignedToId = req.user!.userId;
  } else if (assignedToId) {
    where.assignedToId = assignedToId;
  }

  if (customerId) where.customerId = customerId;
  if (dealId) where.dealId = dealId;
  if (projectId) where.projectId = projectId;
  if (salesOrderId) where.salesOrderId = salesOrderId;
  if (status) where.status = status;
  if (priority) where.priority = priority;

  if (overdue) {
    where.dueDate = { lt: new Date() };
    where.status = { notIn: ['COMPLETED', 'CANCELLED'] };
  }

  if (dueBefore) {
    where.dueDate = { ...(where.dueDate || {}), lte: new Date(dueBefore) };
  }
  if (dueAfter) {
    where.dueDate = { ...(where.dueDate || {}), gte: new Date(dueAfter) };
  }

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [tasks, total] = await Promise.all([
    prisma.task.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      include: taskInclude,
    }),
    prisma.task.count({ where }),
  ]);

  res.json({
    data: tasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}));

// GET /api/tasks/:id
router.get('/:id', authenticateToken, validateParams(taskParamsSchema), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      customer: { select: { id: true, organizationId: true, name: true, customerCode: true, email: true, phone: true } },
      deal: { select: { id: true, title: true, stage: true, customer: { select: { id: true, organizationId: true, name: true } } } },
    },
  });

  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }

  const orgId = resolveTaskOrganizationId(task as any);
  if (!orgId || orgId !== req.user!.organizationId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied');
  }

  if (!managerRoles.includes(req.user!.role) && task.assignedToId !== req.user!.userId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied');
  }

  res.json({ data: task });
}));

// POST /api/tasks
router.post('/', authenticateToken, validateBody(createTaskSchema), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const data = req.body;

  // Verify assignee belongs to organization
  const assignee = await prisma.user.findUnique({
    where: { id: data.assignedToId },
  });

  if (!assignee || assignee.organizationId !== req.user!.organizationId) {
    throw new AppError(404, 'NOT_FOUND', 'Assignee not found');
  }

  // Verify customer if provided
  if (data.customerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: data.customerId },
    });

    if (!customer || customer.organizationId !== req.user!.organizationId) {
      throw new AppError(404, 'NOT_FOUND', 'Customer not found');
    }
  }

  // Verify deal if provided
  if (data.dealId) {
    const deal = await prisma.deal.findUnique({
      where: { id: data.dealId },
      include: { customer: true },
    });

    if (!deal || !deal.customer || deal.customer.organizationId !== req.user!.organizationId) {
      throw new AppError(404, 'NOT_FOUND', 'Deal not found');
    }
  }

  const normalized = normalizeTaskTimestamps(data);

  const task = await prisma.task.create({
    data: {
      ...normalized,
      // DEF-010: `Task.organizationId` is required with no default. The route
      // previously spread only the request body, so every POST /tasks failed
      // with a Prisma validation error and no task could ever be created.
      organizationId: req.user!.organizationId,
      dueDate: normalized.dueDate ?? null,
    } as Prisma.TaskUncheckedCreateInput,
    include: taskInclude,
  });

  res.status(201).json({ data: task });
}));

// PUT /api/tasks/:id
router.put('/:id', authenticateToken, validateParams(taskParamsSchema), validateBody(updateTaskSchema), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const data = req.body;

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      customer: { select: { organizationId: true } },
      deal: { select: { customer: { select: { organizationId: true } } } },
    },
  });

  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found (it may have been deleted)');
  }

  const orgId = resolveTaskOrganizationId(task as any);
  if (!orgId || orgId !== req.user!.organizationId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied');
  }

  if (!managerRoles.includes(req.user!.role) && task.assignedToId !== req.user!.userId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied');
  }

  // Verify assignee if changing
  if (data.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: data.assignedToId },
    });

    if (!assignee || assignee.organizationId !== req.user!.organizationId) {
      throw new AppError(404, 'NOT_FOUND', 'Assignee not found');
    }
  }

  const updateData = normalizeTaskTimestamps(data);

  // Keep `completedAt` consistent with `status` so the mapped task record is
  // truthful after a toggle in either direction. Re-completing an already
  // completed task preserves the original completion timestamp (idempotent).
  if (updateData.status) {
    updateData.completedAt =
      updateData.status === 'COMPLETED' ? task.completedAt ?? new Date() : null;
  }

  let updatedTask;
  try {
    updatedTask = await prisma.task.update({
      where: { id },
      data: updateData,
      include: taskInclude,
    });
  } catch (error) {
    // The task can disappear between the read above and the write.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found (it may have been deleted)');
    }
    throw error;
  }

  res.json({ data: updatedTask });
}));

// DELETE /api/tasks/:id
router.delete('/:id', authenticateToken, authorize('SUPER_ADMIN', 'ADMIN', 'SALES_MANAGER', 'HR_MANAGER', 'PROJECT_MANAGER'), validateParams(taskParamsSchema), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;

  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      customer: { select: { organizationId: true } },
      deal: { select: { customer: { select: { organizationId: true } } } },
    },
  });

  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }

  const orgId = resolveTaskOrganizationId(task as any);
  if (!orgId || orgId !== req.user!.organizationId) {
    throw new AppError(403, 'FORBIDDEN', 'Access denied');
  }

  try {
    await prisma.task.delete({
      where: { id },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    throw error;
  }

  res.json({ message: 'Task deleted successfully' });
}));

export default router;
