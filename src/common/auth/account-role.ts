export const ACTIVE_ROLE_CODES = ['USER', 'ADMIN'] as const;
export type ActiveRoleCode = (typeof ACTIVE_ROLE_CODES)[number];

export function getEffectiveRoleCode(code?: string): ActiveRoleCode {
  return code === 'ADMIN' ? 'ADMIN' : 'USER';
}
