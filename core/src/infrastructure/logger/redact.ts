const SENSITIVE_KEY_PATTERN =
  /pass|secret|token|auth|cookie|api.?key|private.?key|cipher|invite|database.?url|jwt|resend/i;

export function sanitizeUrlPath(url: string): string {
  const idx = url.indexOf('?');
  return idx >= 0 ? url.slice(0, idx) : url;
}

export function redactSensitiveData(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }

  if (seen.has(value)) {
    return '[CIRCULAR]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, seen));
  }

  const input = value as Record<string | symbol, unknown>;
  const sanitized: Record<string | symbol, unknown> = {};

  for (const [key, entry] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = redactSensitiveData(entry, seen);
    }
  }

  // Preservar Symbols internos de Winston (level, splat, message)
  for (const sym of Object.getOwnPropertySymbols(input)) {
    sanitized[sym] = input[sym];
  }

  return sanitized;
}
