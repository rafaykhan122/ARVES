import { dashboardApi } from './api';

// The API caps each page at 100; neither a workspace total nor a search result
// should silently omit requirements beyond the first page.
export async function projectRequirements<T>(id: string, filters = new URLSearchParams()) {
  const query = new URLSearchParams(filters);
  query.set('page_size', '100');
  const records: T[] = [];
  for (let page = 1; ; page++) {
    query.set('page', String(page));
    const batch = await dashboardApi<T[]>(`/api/projects/${id}/requirements/?${query}`);
    records.push(...batch);
    if (batch.length < 100) return records;
  }
}
