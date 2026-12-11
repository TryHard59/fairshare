import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

// A boot without a reachable database should fail within seconds, not after the driver's
// default thirty-second server selection timeout.
const SERVER_SELECTION_TIMEOUT_MS = 5000;

export async function connectToDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS });
  logger.info({ database: mongoose.connection.name }, 'Connected to MongoDB');
}

export async function disconnectFromDatabase() {
  await mongoose.disconnect();
}
