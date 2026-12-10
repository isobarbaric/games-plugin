import { createDatabase } from '../src/database';
import { migrate } from '../src/migrations';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
await migrate(createDatabase(process.env.DATABASE_URL));
console.log('Migrations applied.');
