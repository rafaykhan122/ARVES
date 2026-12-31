'use client';

import { createContext, createElement, useContext, type ComponentType } from 'react';

// Layouts must render the route slot even during session verification.
// Gate the leaf instead, before its component or data effects can run.
export const WorkspaceAccess = createContext(false);

export function withWorkspaceAccess(Page: ComponentType) {
  return function VerifiedWorkspacePage() {
    const verified = useContext(WorkspaceAccess);
    return verified ? createElement(Page) : null;
  };
}
