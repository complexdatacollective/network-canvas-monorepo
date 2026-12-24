'use client';

import { useCallback } from 'react';

import { logout } from '~/actions/auth';

import { useLeavePermission } from './LeaveGuard';

/**
 * Signs out with a full page load. Next keeps the pages that a person has left
 * in the document, hidden, and they must not remain for the next person.
 */
export function useSignOut(): () => Promise<void> {
  const mayLeave = useLeavePermission();
  return useCallback(async () => {
    if (!(await mayLeave())) return;
    await logout();
    window.location.assign('/signin');
  }, [mayLeave]);
}
