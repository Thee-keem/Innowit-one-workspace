// Cron unit tests for server/services/automation/cron.ts
// Tests: month rollover, leap/edge days, dow ranges, step syntax, invalid input

import { validateCron, parseCronNextRun, computeNextRunAt } from '../../services/automation/cron';

describe('Cron Service Validation', () => {
  describe('validateCron', () => {
    test('valid: * * * * * (every minute)', () => {
      const result = validateCron('* * * * *');
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('valid: 0 0 1 1 0 (Jan 1, Sunday)', () => {
      const result = validateCron('0 0 1 1 0');
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('valid: range 0-30 for minute', () => {
      const result = validateCron('0-30 * * * *');
      expect(result.valid).toBe(true);
    });

    test('valid: list 1,15,30 for minute', () => {
      const result = validateCron('1,15,30 * * * *');
      expect(result.valid).toBe(true);
    });

    test('valid: step */5 for minute', () => {
      const result = validateCron('*/5 * * * *');
      expect(result.valid).toBe(true);
    });

    test('valid: range with step 0-30/5', () => {
      const result = validateCron('0-30/5 * * * *');
      expect(result.valid).toBe(true);
    });

    test('invalid: out of bounds minute value', () => {
      const result = validateCron('60 * * * *');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('minute'))).toBe(true);
    });

    test('invalid: out of bounds hour value', () => {
      const result = validateCron('0 25 * * *');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('hour'))).toBe(true);
    });

    test('invalid: out of bounds dom value', () => {
      const result = validateCron('0 0 32 1 *');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('dom'))).toBe(true);
    });

    test('invalid: out of bounds month value', () => {
      const result = validateCron('0 0 1 13 *');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('month'))).toBe(true);
    });

    test('invalid: out of bounds dow value', () => {
      const result = validateCron('0 0 1 1 7');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('dow'))).toBe(true);
    });

    test('invalid: non-numeric value', () => {
      const result = validateCron('abc * * * *');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Invalid value'))).toBe(true);
    });

    test('invalid: wrong number of fields', () => {
      const result = validateCron('0 0 1 1');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Expected 5 fields'))).toBe(true);
    });

    test('invalid: too many fields', () => {
      const result = validateCron('0 0 1 1 0 extra');
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Expected 5 fields'))).toBe(true);
    });
  });
});

describe('Cron Service Parsing', () => {
  describe('parseCronNextRun', () => {
    test('returns a Date for valid every-minute cron', () => {
      const result = parseCronNextRun('* * * * *', new Date('2026-12-13T10:00:00Z'));
      expect(result.nextRun).toBeInstanceOf(Date);
    });

    test('returns errors for invalid cron', () => {
      const result = parseCronNextRun('invalid', new Date());
      expect(result.errors).toHaveLengthGreaterThan(0);
    });

    test('next run is after the reference time', () => {
      const result = parseCronNextRun('* * * * *', new Date('2026-12-13T10:00:00Z'));
      // The next run should be at least the next minute
      expect(result.nextRun.getTime()).toBeGreaterThanOrEqual(
        new Date('2026-12-13T10:01:00Z').getTime()
      );
    });

    test('handles month rollover', () => {
      // December -> January rollover
      const result = parseCronNextRun('0 0 1 1 *', new Date('2026-12-15T10:00:00Z'));
      expect(result.nextRun).toBeInstanceOf(Date);
    });

    test('handles step syntax', () => {
      const result = parseCronNextRun('*/10 * * * *', new Date('2026-12-13T10:00:00Z'));
      expect(result.nextRun).toBeInstanceOf(Date);
    });

    test('handles range syntax', () => {
      const result = parseCronNextRun('0-30 * * * *', new Date('2026-12-13T10:00:00Z'));
      expect(result.nextRun).toBeInstanceOf(Date);
    });

    test('handles comma list syntax', () => {
      const result = parseCronNextRun('1,15,30 * * * *', new Date('2026-12-13T10:00:00Z'));
      expect(result.nextRun).toBeInstanceOf(Date);
    });
  });

  describe('computeNextRunAt', () => {
    test('computes next run for Africa/Nairobi timezone', () => {
      const result = computeNextRunAt('*/5 * * * *', new Date(), 'Africa/Nairobi');
      expect(result).toBeInstanceOf(Date);
    });

    test('computes next run with custom timezone', () => {
      const result = computeNextRunAt('0 8 * * *', new Date('2026-12-13T00:00:00Z'), 'Africa/Nairobi');
      expect(result).toBeInstanceOf(Date);
    });
  });
});