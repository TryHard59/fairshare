import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';

/**
 * Gives the calling test file its own database, emptied before every test, with all model
 * indexes built up front so unique constraints behave exactly as they do in production.
 */
export function useTestDatabase() {
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: `test-${randomUUID()}` });
    await mongoose.connection.syncIndexes();
  });

  beforeEach(async () => {
    const collections = Object.values(mongoose.connection.collections);
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}
