import { createDatabase } from './database';
import { ListingService } from './service';

import { AsyncLocalStorage } from 'node:async_hooks';
const requests = new AsyncLocalStorage<ListingService>();
export function withCatalog<T>(service: ListingService, work: () => T): T {
  return requests.run(service, work);
}

let service: ListingService | undefined;

export function hasCatalogDatabase() {
  return Boolean(requests.getStore() || process.env.DATABASE_URL);
}

export function catalogService() {
  const requestService = requests.getStore();
  if (requestService) return requestService;
  if (!process.env.DATABASE_URL) throw new Error('Database not configured.');
  return service ??= new ListingService(createDatabase(process.env.DATABASE_URL));
}
