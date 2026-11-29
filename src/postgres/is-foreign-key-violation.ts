// O PostgreSQL 18 usa 23001 (restrict_violation) para ON DELETE RESTRICT;
// versoes anteriores e as demais chaves estrangeiras usam 23503.
const FOREIGN_KEY_VIOLATION_CODES = ['23001', '23503'];

export function isForeignKeyViolation(error: { code?: string }): boolean {
  return FOREIGN_KEY_VIOLATION_CODES.includes(error?.code);
}
