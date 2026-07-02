// src/hooks/useViewType.ts
// Determines what dashboard layout to show based on the user's scope

import type { Scope } from './useScope';

export type ViewType = 'overview' | 'bank_manager' | 'team_lead' | 'counselor';

/**
 * overview    — empty banks + empty owners → CEO / Admin — sees all 25 banks
 * bank_manager — non-empty banks + empty owners → Manager — specific banks, all counselors
 * team_lead   — non-empty banks + non-empty owners (>1 owner) → Team lead
 * counselor   — non-empty banks + exactly 1 owner → single counselor
 */
export function useViewType(scope: Pick<Scope, 'banks' | 'owners'>): ViewType {
  const { banks, owners } = scope;

  if (banks.length === 0 && owners.length === 0) return 'overview';
  if (banks.length  > 0 && owners.length === 0) return 'bank_manager';
  if (banks.length  > 0 && owners.length === 1) return 'counselor';
  if (banks.length  > 0 && owners.length  > 1) return 'team_lead';
  return 'overview';
}

export const VIEW_LABELS: Record<ViewType, string> = {
  overview:     'CEO Overview',
  bank_manager: 'Bank Manager',
  team_lead:    'Team Lead',
  counselor:    'My Dashboard',
};
