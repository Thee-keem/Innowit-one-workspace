import express from 'express';
import { createServer } from 'http';
import { createHash } from 'crypto';
import { spawnSync } from 'child_process';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { prisma } from './prisma';
import { initializeRealtimeGateway } from './services/realtime/RealtimeGateway';
import { buildHelmetOptions } from './config/security';
import { ensureLocalSeed } from './bootstrap/ensureLocalSeed';

// Load environment variables
dotenv.config();

// Bundled migration mode: run `prisma migrate deploy` and exit before starting HTTP server
if (process.env.PRISMA_MIGRATE_DEPLOY === 'true') {
  const prismaCli = path.resolve(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
  const schemaPath = path.resolve(process.cwd(), 'prisma', 'schema.prisma');
  console.log('[Migration] Running prisma migrate deploy...');
  const result = spawnSync(
    process.execPath,
    [prismaCli, 'migrate', 'deploy', '--schema', schemaPath],
    { stdio: 'inherit', env: process.env }
  );
  if (result.error) {
    console.error('[Migration] Failed to spawn Prisma CLI:', result.error);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || 'localhost';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3002';
const CORS_ORIGINS = FRONTEND_URL === 'tauri://localhost'
  ? ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']
  : FRONTEND_URL;

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1);

// Security middleware
app.use(
  helmet(
    buildHelmetOptions(
      process.env.NODE_ENV,
      FRONTEND_URL,
      process.env.PUBLIC_API_URL || process.env.API_URL
    )
  )
);

// CORS configuration
app.use(cors({
  origin: CORS_ORIGINS,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting:
// - Auth endpoints keep a strict per-IP brute-force limit.
// - General /api endpoints key by authenticated token hash (falling back to IP)
//   with a realistic multi-module ERP SPA quota, leaving /health and /ready unthrottled.
const authLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || '30', 10),
  message: { error: 'Too many authentication attempts, please try again later', code: 'AUTH_RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '2000', 10),
  keyGenerator: (req) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return `token:${createHash('sha256').update(authHeader.slice(7)).digest('hex').slice(0, 16)}`;
    }
    return ipKeyGenerator(req.ip || '');
  },
  message: { error: 'Too many requests, please try again later', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api', apiLimiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Request logging (development)
if (process.env.NODE_ENV === 'development') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
    });
    next();
  });
}

// Health check endpoint (no auth required)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
    version: '1.0.0',
  });
});

// Readiness check endpoint (verifies DB connection)
app.get('/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString(),
      database: 'connected',
    });
  } catch (error) {
    res.status(503).json({
      status: 'not ready',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: process.env.NODE_ENV === 'production' ? undefined : (error as Error).message,
    });
  }
});

// API routes (protected)
const apiRouter = express.Router();

// NOTE (audit fix AUTH-0): the previous blanket `apiRouter.use(authenticateToken)`
// sat BEFORE the route mounts, including `/auth`, which made `POST /auth/login`
// and `POST /auth/refresh` unreachable (they demanded a Bearer token to log in).
// Authentication is enforced per-endpoint by every route chain
// (`authenticateToken` / `authorize`), and `/auth/logout` is intentionally
// token-optional. Do not re-add a router-level auth gate above the mounts.
// (The `authenticateToken` import was removed with it — every route imports it
// from middleware/auth directly.)

// Import and mount route handlers
import authRoutes from './routes/auth';
import organizationRoutes from './routes/organizations';
import userRoutes from './routes/users';
import branchRoutes from './routes/branches';
import customerRoutes from './routes/customers';
import dealRoutes from './routes/deals';
import taskRoutes from './routes/tasks';
import accountRoutes from './routes/accounts';
import journalRoutes from './routes/journal';
import productRoutes from './routes/products';
import warehouseRoutes from './routes/warehouses';
import inventoryRoutes from './routes/inventory';
import salesOrderRoutes from './routes/salesOrders';
import quotationRoutes from './routes/quotations';
import invoiceRoutes from './routes/invoices';
import paymentRoutes from './routes/payments';
import creditNoteRoutes from './routes/creditNotes';
import etimsRoutes from './routes/etims';
import supplierRoutes from './routes/suppliers';
import purchaseOrderRoutes from './routes/purchaseOrders';
import departmentRoutes from './routes/departments';
import employeeRoutes from './routes/employees';
import payrollRoutes from './routes/payroll';
import channelRoutes from './routes/channels';
import messageRoutes from './routes/messages';
import conversationRoutes from './routes/conversations';
import notificationRoutes from './routes/notifications';
import attachmentRoutes from './routes/attachments';
import meetingRoutes from './routes/meetings';
import auditRoutes from './routes/audit';
import accountingRoutes from './routes/accounting';
import importWizardRoutes from './routes/importWizard';
import supplierBillRoutes from './routes/supplierBills';
import supplierPaymentRoutes from './routes/supplierPayments';
import salesRepRoutes from './routes/salesReps';
import crmAnalyticsRoutes from './routes/crmAnalytics';
import crmPremiumRoutes from './routes/crmPremium';
import productionRoutes from './routes/production';
import salesRoutes from './routes/sales';
import salesReturnsRoutes from './routes/salesReturns';
import procurementRoutes from './routes/procurement';
import attendanceRoutes from './routes/attendance';
import leaveRoutes from './routes/leave';
// IOU-STARTUP-003 DEF-016 — real automation backend.
import automationRoutes from './routes/automations';
import { startScheduler, stopScheduler } from './services/automation/scheduler';
import { ensureSystemAutomationRules } from './services/automation/seed';

apiRouter.use('/auth', authRoutes);
apiRouter.use('/organizations', organizationRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/branches', branchRoutes);
apiRouter.use('/customers', customerRoutes);
apiRouter.use('/deals', dealRoutes);
apiRouter.use('/tasks', taskRoutes);
apiRouter.use('/accounts', accountRoutes);
apiRouter.use('/journal', journalRoutes);
apiRouter.use('/products', productRoutes);
apiRouter.use('/warehouses', warehouseRoutes);
apiRouter.use('/inventory', inventoryRoutes);
apiRouter.use('/sales-orders', salesOrderRoutes);
apiRouter.use('/quotations', quotationRoutes);
apiRouter.use('/invoices', invoiceRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/credit-notes', creditNoteRoutes);
apiRouter.use('/etims', etimsRoutes);
// NOTE (QA fix DEF-003): the `/bills` and `/payments` sub-routers must be mounted
// BEFORE the bare supplier router, whose `GET /:id` would otherwise capture
// `/suppliers/bills` and fail UUID validation with 400 Invalid supplier ID.
apiRouter.use('/suppliers', supplierBillRoutes);
apiRouter.use('/suppliers', supplierPaymentRoutes);
apiRouter.use('/suppliers', supplierRoutes);
apiRouter.use('/purchase-orders', purchaseOrderRoutes);
apiRouter.use('/departments', departmentRoutes);
apiRouter.use('/employees', employeeRoutes);
apiRouter.use('/payroll', payrollRoutes);
apiRouter.use('/channels', channelRoutes);
apiRouter.use('/messages', messageRoutes);
apiRouter.use('/conversations', conversationRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/attachments', attachmentRoutes);
apiRouter.use('/meetings', meetingRoutes);
apiRouter.use('/audit', auditRoutes);
apiRouter.use('/accounting', accountingRoutes);
apiRouter.use('/import-wizard', importWizardRoutes);
apiRouter.use('/sales-reps', salesRepRoutes);
apiRouter.use('/crm/analytics', crmAnalyticsRoutes);
apiRouter.use('/crm/premium', crmPremiumRoutes);
apiRouter.use('/production', productionRoutes);
apiRouter.use('/sales', salesRoutes);
apiRouter.use('/sales-returns', salesReturnsRoutes);
apiRouter.use('/procurement', procurementRoutes);
apiRouter.use('/attendance', attendanceRoutes);
apiRouter.use('/leave', leaveRoutes);
// IOU-STARTUP-003 DEF-016 — workflow automation rules, history, alerts.
apiRouter.use('/automations', automationRoutes);

app.use('/api', apiRouter);

// ---------------------------------------------------------------------------
// IOU-STARTUP-003 DEF-012 — authenticated, local-only graceful shutdown.
// The Tauri shell generates a fresh token per launch and passes it as
// INNOWIT_SHUTDOWN_TOKEN. Without a matching token this endpoint is invisible
// (404) so it adds no attack surface to the product API.
// ---------------------------------------------------------------------------
const SHUTDOWN_TOKEN = process.env.INNOWIT_SHUTDOWN_TOKEN;

app.post('/internal/shutdown', (req, res) => {
  if (!SHUTDOWN_TOKEN) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  const provided = req.header('x-innowit-shutdown-token');
  if (provided !== SHUTDOWN_TOKEN) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  res.status(202).json({ status: 'shutting_down' });
  setImmediate(() => {
    void shutdown('tauri-request');
  });
});

// 404 handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

// Create HTTP server
const httpServer = createServer(app);

// Initialize Socket.IO
const realtimeGateway = initializeRealtimeGateway(httpServer);
console.log('🔌 Socket.IO server initialized');

// Graceful shutdown (IOU-STARTUP-003 DEF-012): stop accepting connections,
// close the realtime gateway, release Prisma connections, then exit. A hard
// timeout guarantees the process cannot hang the desktop shell on quit.
let shuttingDown = false;
async function shutdown(reason: string = 'signal') {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`[Shutdown] Graceful shutdown started (${reason})...`);

  const forceExit = setTimeout(() => {
    console.error('[Shutdown] Forcing exit after 8s timeout');
    process.exit(1);
  }, 8000);
  forceExit.unref();

  try {
    await stopScheduler(httpServer);
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    realtimeGateway.getIO().close();
    await prisma.$disconnect();
  } catch (err) {
    console.error('[Shutdown] Error while closing resources:', err);
  }

  clearTimeout(forceExit);
  console.log('[Shutdown] Complete');
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

// Start server after ensuring empty local databases are seeded
async function startServer() {
  try {
    await ensureLocalSeed();
  } catch (err) {
    console.error('[Bootstrap] Initial local seed failed (continuing startup):', err);
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`🚀 Innowit One API server running on http://${HOST}:${PORT}`);
    console.log(`   Health: http://${HOST}:${PORT}/health`);
    console.log(`   Ready:  http://${HOST}:${PORT}/ready`);
    console.log(`   Environment: ${process.env.NODE_ENV}`);

    // IOU-STARTUP-003 DEF-016: seed protected system rules, then start the
    // in-process automation scheduler. A refusal (e.g. protected database)
    // must never take the product API down, so both are guarded.
    void ensureSystemAutomationRules()
      .catch((err) => {
        console.error('[Automation] System rule seed failed (continuing startup):', err);
      })
      .finally(() => {
        try {
          startScheduler(httpServer);
        } catch (err) {
          console.error('[Automation] Scheduler refused to start:', err);
        }
      });
  });
}

void startServer();

export default app;
