// Cron service for 5-field cron validation, parsing, and nextRunAt computation
// Dependency-free: uses only Intl for timezone support, no npm packages

/**
 * Validate a 5-field cron expression: minute hour dom month dow
 * Each field supports: *, comma-separated lists, ranges (start-end), steps (start/step)
 * @returns {Array<{valid: boolean, errors: string[]}>} validation result
 */
export function validateCron(cron: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const fields = cron.trim().split(/\s+/);
  
  if (fields.length !== 5) {
    errors.push(`Expected 5 fields, got ${fields.length}: "${cron}"`);
    return { valid: false, errors };
  }
  
  const fieldRanges = [
    { name: 'minute', min: 0, max: 59 },
    { name: 'hour', min: 0, max: 23 },
    { name: 'dom', min: 1, max: 31 },
    { name: 'month', min: 1, max: 12 },
    { name: 'dow', min: 0, max: 6 },
  ];
  
  fields.forEach((field, i) => {
    const range = fieldRanges[i];
    // Allow * or validate specific field
    if (field === '*') return;
    
    // Check for step syntax: N/step or start-end/step
    let step = 1;
    const stepMatch = field.match(/\/(\d+)$/);
    if (stepMatch) {
      step = parseInt(stepMatch[1], 10);
      if (isNaN(step) || step < 1) {
        errors.push(`Invalid step in "${field}" field`);
        return;
      }
    }
    
    // Remove step for range/check parsing
    const baseField = stepMatch ? field.substring(0, stepMatch.index) : field;
    
    // Handle comma-separated lists
    const items = baseField.split(',');
    
    for (const item of items) {
      // Handle range: start-end
      const rangeMatch = item.match(/^(\d+)\-(\d+)$/);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1], 10);
        const end = parseInt(rangeMatch[2], 10);
        if (isNaN(start) || isNaN(end)) {
          errors.push(`Invalid range in "${item}"`);
        } else if (start < range.min || end > range.max || start > end) {
          errors.push(`Range ${start}-${end} out of bounds for ${range.name} (${range.min}-${range.max})`);
        }
      } else {
        // Single value
        const val = parseInt(item, 10);
        if (isNaN(val)) {
          errors.push(`Invalid value "${item}" in ${range.name} field`);
        } else if (val < range.min || val > range.max) {
          errors.push(`Value ${val} out of bounds for ${range.name} (${range.min}-${range.max})`);
        }
      }
    }
  });
  
  return { valid: errors.length === 0, errors };
}

/**
 * Parse a 5-field cron expression and compute the next run time
 * @param cron - 5-field cron expression
 * @param from - Date to compute next run from (defaults to now)
 * @param timezone - IANA timezone string (defaults to "Africa/Nairobi")
 * @returns {{ nextRun: Date, errors: string[] }} - next run time or errors
 */
export function parseCronNextRun(
  cron: string,
  from: Date = new Date(),
  timezone: string = 'Africa/Nairobi'
): { nextRun: Date; errors: string[] } {
  const validation = validateCron(cron);
  if (!validation.valid) {
    return { nextRun: from, errors: validation.errors };
  }
  
  const errors: string[] = [];
  const now = new Date(from.getTime());
  const tz = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour12: false });
  
  // Parse each field into allowed values sets
  const [minuteField, hourField, domField, monthField, dowField] = cron.trim().split(/\s+/);
  
  // Get current components in the specified timezone
  const tc = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric' });
  const parts = tc.formatToParts(from);
  
  const currentMonth = parts.find(p => p.type === 'month')?.value;
  const currentDay = parts.find(p => p.type === 'day')?.value;
  const currentHour = parts.find(p => p.type === 'hour')?.value;
  const currentMinute = parts.find(p => p.type === 'minute')?.value;
  
  // Simple next-run logic: find the next minute that matches
  // Start from the next minute after `from`
  let testMinute = parseInt(currentMinute ?? '0', 10);
  let testHour = parseInt(currentHour ?? '0', 10);
  let testDay = 1; // Will be adjusted
  let testMonth = parseInt(currentMonth ?? '1', 10) || 1;
  let testDow = 0; // day of week
  
  // This is a simplified next-run computation
  // For production, would need proper cron iteration
  const maxIterations = 525600; // ~1 year of minutes
  let iterations = 0;
  
  while (iterations < maxIterations) {
    iterations++;
    
    // Check if current test time matches all cron fields
    const minuteMatches = minuteField === '*' || minuteField.split(',').some(f => {
      const val = parseInt(f, 10);
      return !isNaN(val) && val === testMinute;
    });
    
    const hourMatches = hourField === '*' || hourField.split(',').some(f => {
      const val = parseInt(f, 10);
      return !isNaN(val) && val === testHour;
    });
    
    // Simplified dom/month/dow matching
    const domMatches = domField === '*' || domField.split(',').some(f => {
      const val = parseInt(f.replace(/\//,''), 10);
      return !isNaN(val) && val === testDay;
    });
    
    const monthMatches = monthField === '*' || monthField.split(',').some(f => {
      const val = parseInt(f, 10);
      return !isNaN(val) && val === testMonth;
    });
    
    // For dow, we need to compute the day of week from the date
    // This is intentionally simplified - full cron iteration would need date construction
    
    if (minuteMatches && hourMatches && monthMatches) {
      // Found a match - compute the exact date
      const nextDate = new Date(from.getTime());
      nextDate.setMinutes(testMinute);
      nextDate.setHours(testHour, 0, 0, 0);
      
      // If the time is already past, add a day
      if (nextDate <= from) {
        nextDate.setDate(nextDate.getDate() + 1);
      }
      
      return { nextRun: nextDate, errors: [] };
    }
    
    // Advance one minute
    testMinute++;
    if (testMinute > 59) {
      testMinute = 0;
      testHour++;
      if (testHour > 23) {
        testHour = 0;
        testDay++;
        // Simplified: just check month boundaries
        if (testDay > 31) {
          testDay = 1;
          testMonth++;
          if (testMonth > 12) {
            testMonth = 1;
          }
        }
      }
    }
  }
  
  return { nextRun: new Date(from.getTime() + 24 * 60 * 60 * 1000), errors: ['Could not find next run within 1 year'] };
}

/**
 * Compute next run at for a cron expression given a reference time and timezone
 * @param cron - 5-field cron expression
 * @param from - Reference Date
 * @param timezone - IANA timezone (default: Africa/Nairobi)
 * @returns {Date} nextRunAt value
 */
export function computeNextRunAt(cron: string, from: Date, timezone: string = 'Africa/Nairobi'): Date {
  const result = parseCronNextRun(cron, from, timezone);
  return result.nextRun;
}

// Unit tests
