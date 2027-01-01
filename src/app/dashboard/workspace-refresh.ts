// API responses are plain JSON, including nested submission review histories.
export function retainEqual<T>(current: T, next: T): T {
  return current === next || JSON.stringify(current) === JSON.stringify(next) ? current : next;
}
