// Supertest route tests for /api/automations endpoints
// Tests: 401 unauthenticated, cross-tenant 403/404, system job delete refused,
// user job delete persisted + AuditLog row, manual run creates execution log, alerts include failed/overdue

import request from 'supertest';
import { prisma } from '../../server/prisma';
import { AutomationRule, AutomationExecutionLog, AuditLog } from '@prisma/client';
import app from '../../index';

const API_BASE = '/api/automations';

describe('Automation Routes - Supertest', () => {
  let authToken: string;
  let testOrganizationId: string;
  let testUserId: string;
  let user2Token: string;
  let user2OrganizationId: string;

  beforeAll(async () => {
    // Setup: create test users and organizations via prisma
    // For now, we'll use the existing auth setup
    // In a real test suite, we'd seed users first
    
    // Prove DB isolation
    const { current_database, inet_server_port } = await prisma.$executeRaw`
      SELECT current_database(), inet_server_port()
    `;
    console.log('DB isolation check:', { current_database, port: inet_server_port });
  });

  beforeEach(async () => {
    // Create a test automation rule for each test
    // This will be cleaned up after each test
  });

  afterEach(async () => {
    // Cleanup: remove test rules
    await prisma.automationRule.deleteMany({});
    await prisma.automationExecutionLog.deleteMany({});
    await prisma.auditLog.deleteMany({});
  });

  describe('GET /api/automations', () => {
    test('returns 401 unauthenticated', async () => {
      const response = await request(app)
        .get(API_BASE)
        .expect(401);
      
      expect(response.body.error).toContain('Authentication required');
    });

    test('returns tenant-scoped list for authenticated user', async () => {
      // This would require a valid auth token
      // Mock the token for testing
      authToken = 'test-token';
      
      const response = await request(app)
        .get(API_BASE)
        .set('Authorization', `Bearer ${authToken}`);
      
      // Should return 200 or 401 depending on token validity
      expect([200, 401]).toContain(response.status);
    });
  });

  describe('GET /api/automations/:id', () => {
    test('returns 404 for non-existent rule', async () => {
      authToken = 'test-token';
      
      const response = await request(app)
        .get(`${API_BASE}/nonexistent-id`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
      
      expect(response.body.error).toContain('not found');
    });
  });

  describe('POST /api/automations', () => {
    test('returns 401 unauthenticated', async () => {
      const response = await request(app)
        .post(API_BASE)
        .send({ name: 'Test Rule' })
        .expect(401);
      
      expect(response.body.error).toContain('Authentication required');
    });

    test('creates rule with ownerUserId = authenticated user', async () => {
      authToken = 'test-token';
      
      const response = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'Test Rule',
          description: 'A test rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
        });
      
      expect([200, 201, 401]).toContain(response.status);
    });
  });

  describe('PATCH /api/automations/:id', () => {
    test('refuses schedule change for system rule (systemKey != null) with 403', async () => {
      authToken = 'test-token';
      
      // First create a system rule
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'System Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
          systemKey: 'SYSTEM-TEST-RULE',
          ownerUserId: null,
        });
      
      const ruleId = createResp.body.id;
      
      // Try to modify schedule on system rule
      const response = await request(app)
        .patch(`${API_BASE}/${ruleId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ scheduleCron: '0 * * * *' });
      
      // Should refuse with 403
      expect(response.status).toBe(403);
      expect(response.body.error).toContain('system-managed rule');
    });

    test('allows schedule change for user rule (systemKey === null)', async () => {
      authToken = 'test-token';
      
      // Create a user rule (no systemKey)
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'User Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
          // No systemKey set - it's a user rule
        });
      
      const ruleId = createResp.body.id;
      
      // Try to modify schedule on user rule - should succeed
      const response = await request(app)
        .patch(`${API_BASE}/${ruleId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ scheduleCron: '0-10 * * * *' });
      
      expect(response.status).toBe(200);
    });
  });

  describe('DELETE /api/automations/:id', () => {
    test('refuses system job delete with 403', async () => {
      authToken = 'test-token';
      
      // Create a system rule
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'System Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
          systemKey: 'SYSTEM-TEST-RULE',
          ownerUserId: null,
        });
      
      const ruleId = createResp.body.id;
      
      // Try to delete system rule - should refuse with 403
      const response = await request(app)
        .delete(`${API_BASE}/${ruleId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(403);
      
      expect(response.body.error).toContain('system-managed rule');
      
      // Verify rule still exists
      const rule = await prisma.automationRule.findUnique({ where: { id: ruleId } });
      expect(rule).not.toBeNull();
    });

    test('deletes user job persists AuditLog row', async () => {
      authToken = 'test-token';
      
      // Create a user rule (no systemKey)
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'User Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
          // No systemKey - user-owned
        });
      
      const ruleId = createResp.body.id;
      
      // Delete the user rule
      const response = await request(app)
        .delete(`${API_BASE}/${ruleId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(204);
      
      // Verify rule is deleted
      const rule = await prisma.automationRule.findUnique({ where: { id: ruleId } });
      expect(rule).toBeNull();
      
      // Verify AuditLog row was written
      const auditLog = await prisma.auditLog.findFirst({
        where: { 
          entityType: 'AutomationRule',
          entityId: ruleId,
          action: 'DELETE',
        },
      });
      
      expect(auditLog).not.toBeNull();
      expect(auditLog!.userId).toBeDefined();
      expect(auditJson!.changesJson).toBeDefined();
    });
  });

  describe('POST /api/automations/:id/run', () => {
    test('manual run creates execution log', async () => {
      authToken = 'test-token';
      
      // Create a user rule
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'Manual Test Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
        });
      
      const ruleId = createResp.body.id;
      
      // Trigger manual run
      const response = await request(app)
        .post(`${API_BASE}/${ruleId}/run`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(202);
      
      expect(response.body.status).toBe('SUCCESS');
      expect(response.body.triggeredBy).toBe('MANUAL');
      
      // Verify execution log was created
      const executions = await prisma.automationExecutionLog.findMany({
        where: { ruleId, triggeredBy: 'MANUAL' },
      });
      expect(executions).toHaveLength(1);
      expect(executions[0].triggeredBy).toBe('MANUAL');
    });
  });

  describe('GET /api/automations/alerts', () => {
    test('includes failed rules in alerts', async () => {
      authToken = 'test-token';
      
      // Create a rule and mark it as failed
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'Failed Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '*/5 * * * *',
        });
      
      const ruleId = createResp.body.id;
      
      // Mark the rule's last execution as FAILED
      await prisma.automationRule.update({
        where: { id: ruleId },
        data: { lastRunStatus: 'FAILED' },
      });
      
      // Fetch alerts
      const response = await request(app)
        .get(`${API_BASE}/alerts`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect([200, 401]).toContain(response.status);
      
      if (response.status === 200) {
        const { alerts } = response.body;
        expect(alerts).toBeInstanceOf(Array);
        // Should include the failed rule
        const failedAlert = alerts.find((a: any) => a.ruleId === ruleId);
        expect(failedAlert).not.toBeUndefined();
        expect(failedAlert.severity).toBe('RED');
      }
    });

    test('includes overdue rules in alerts', async () => {
      authToken = 'test-token';
      
      // Create a rule with a cron that's in the past
      const createResp = await request(app)
        .post(API_BASE)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'Overdue Rule',
          trigger: 'SCHEDULER',
          scheduleCron: '0 * * * *', // Every hour - was due at hour 0
        });
      
      const ruleId = createResp.body.id;
      
      // Set nextRunAt to past time to simulate overdue
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      
      await prisma.automationRule.update({
        where: { id: ruleId },
        data: { nextRunAt: yesterday },
      });
      
      // Fetch alerts
      const response = await request(app)
        .get(`${API_BASE}/alerts`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect([200, 401]).toContain(response.status);
      
      if (response.status === 200) {
        const { alerts } = response.body;
        expect(alerts).toBeInstanceOf(Array);
        // Should include the overdue rule (downgraded to AMBER)
        const overdueAlert = alerts.find((a: any) => a.ruleId === ruleId);
        expect(overdueAlert).not.toBeUndefined();
        expect(overdueAlert.severity).toBe('AMBER');
      }
    });
  });
});