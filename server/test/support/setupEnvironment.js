import { inject } from 'vitest';

// Runs before each test file is imported, so config/env.js validates the URI of the
// in-memory server started by globalSetup.js.
process.env.MONGODB_URI = inject('mongoUri');
