// API responses are plain JSON, including nested submission review histories.
export function retainEqual<T>(current: T, next: T): T {
  return current === next || JSON.stringify(current) === JSON.stringify(next) ? current : next;
}

export function newestFirst<T>(current: T[], oldestFirst: T[]) {
  return retainEqual(current, oldestFirst.slice().reverse());
}

export async function submissionCounts(readPage: (page: number, size: number) => Promise<{ status: string }[]>) {
  const size = 100;
  let total = 0;
  let reviewed = 0;
  for (let page = 1; ; page++) {
    const rows = await readPage(page, size);
    for (const row of rows) {
      if (row.status === 'DRAFT') continue;
      total++;
      if (row.status === 'REVIEWED') reviewed++;
    }
    if (rows.length < size) return { total, reviewed };
  }
}

export type Invitation = { id: string; status: string; delivery_status: string; expires_at: string; revoked_at: string | null; created_at?: string };
type Member = { is_owner: boolean; is_active: boolean };
export type Summary = {
  requirements?: number;
  invitations?: Invitation[];
  pendingInvitations?: number;
  latestExpired?: boolean;
  members?: { active: number; joined: boolean };
  submissions?: { total: number; reviewed: number };
  open?: number;
  unavailable?: string[];
};

export async function readSummary(
  id: string,
  get: <T>(path: string) => Promise<T>,
  requirements: () => Promise<unknown[]>,
): Promise<Summary> {
  const base = '/api/projects/' + id;
  const results = await Promise.allSettled([
    requirements().then(rows => rows.length),
    get<Invitation[]>(base + '/invitations'),
    get<Member[]>(base + '/members').then(rows => ({
      active: rows.filter(member => member.is_active).length,
      joined: rows.some(member => member.is_active && !member.is_owner),
    })),
    submissionCounts((page, size) => get(base + '/client-submissions/?page_size=' + size + '&page=' + page)),
    get<unknown[]>(base + '/clarifications/?status=OPEN').then(rows => rows.length),
  ] as const);
  const [req, invites, members, submissions, open] = results;
  // Expiry can change without the server changing the invitation payload.
  const now = Date.now();
  const invitations = invites.status === 'fulfilled' ? [...invites.value].sort((a, b) =>
    Date.parse(b.created_at || '1970-01-01') - Date.parse(a.created_at || '1970-01-01')) : undefined;
  const names = ['requirements', 'invitations', 'members', 'submissions', 'clarifications'];
  return {
    unavailable: names.filter((_, index) => results[index].status === 'rejected'),
    ...(req.status === 'fulfilled' && { requirements: req.value }),
    ...(invitations && {
      invitations,
      pendingInvitations: invitations.filter(item => item.status === 'pending' &&
        !item.revoked_at && Date.parse(item.expires_at) > now).length,
      latestExpired: Boolean(invitations[0] && Date.parse(invitations[0].expires_at) <= now),
    }),
    ...(members.status === 'fulfilled' && { members: members.value }),
    ...(submissions.status === 'fulfilled' && { submissions: submissions.value }),
    ...(open.status === 'fulfilled' && { open: open.value }),
  };
}

// Polls share the active read. A completed mutation invalidates that read and
// requires one fresh pass, even if several mutations finish together.
export function createProjectRefresh<T>(
  read: () => Promise<T>,
  publish: (data: T, background: boolean) => void,
  fail: (error: unknown, background: boolean) => void,
) {
  let active: Promise<void> | undefined;
  let pending = false;
  let background = false;
  return function refresh(mode: 'poll' | 'foreground' | 'mutation' = 'foreground') {
    if (active) {
      if (mode === 'mutation') pending = true;
      if (mode !== 'poll') background = false;
      return active;
    }
    background = mode === 'poll';
    active = (async () => {
      try {
        do {
          pending = false;
          try {
            const data = await read();
            if (!pending) publish(data, background);
          } catch (error) {
            if (!pending) fail(error, background);
          }
          background = false;
        } while (pending);
      } finally {
        active = undefined;
      }
    })();
    return active;
  };
}
