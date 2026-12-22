/** Fetch, validate and cache a policy model from /models/<id>.json. */
import { Policy, type ModelJson } from './policy';

export type ModelId = 'rookie' | 'club' | 'champion';
const cache = new Map<ModelId, Promise<Policy>>();

export function loadModel(id: ModelId, fetcher: typeof fetch = fetch): Promise<Policy> {
  let p = cache.get(id);
  if (!p) {
    p = fetcher(`/models/${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`model ${id}: HTTP ${r.status}`);
        return r.json() as Promise<ModelJson>;
      })
      .then((json) => new Policy(json));
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

export function clearModelCache(): void {
  cache.clear();
}
