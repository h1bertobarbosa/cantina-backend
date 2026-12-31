export const USER_ROLES = ['operator', 'admin', 'auditor'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Papeis que a API pode atribuir. O de auditor enxerga todas as contas e so e dado por SQL. */
export const ASSIGNABLE_ROLES = ['operator', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];
