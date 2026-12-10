import { createDatabase } from './database';
import { ListingService } from './service';

let service: ListingService | undefined;

export function catalogService() {
  if (!process.env.DATABASE_URL) throw new Error('Database not configured.');
  return service ??= new ListingService(createDatabase(process.env.DATABASE_URL));
}
