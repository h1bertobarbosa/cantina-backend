const UNIQUE_VIOLATION_CODE = '23505';

export function isUniqueViolation(
  error: { code?: string; constraint?: string },
  constraint?: string,
): boolean {
  return (
    error?.code === UNIQUE_VIOLATION_CODE &&
    (!constraint || error.constraint === constraint)
  );
}
