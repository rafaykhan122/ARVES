export const addRequirementHref = '/dashboard/requirements?create=1';

// Consume the shortcut in the current history entry, never in persistent storage.
export function consumeRequirementIntent(url: URL, projects: readonly { id: string }[], history: History) {
  if (url.pathname !== '/dashboard/requirements' || url.searchParams.get('create') !== '1') return false;
  url.searchParams.delete('create');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return Boolean(projects[0]?.id);
}
