import { createApp } from './app.js';
import { connectToDatabase, disconnectFromDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

await connectToDatabase(env.MONGODB_URI);

const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    throw error;
  }
  logger.info({ port: env.PORT }, 'FairShare API listening');
});

async function shutDown(signal) {
  logger.info({ signal }, 'Shutting down');
  server.close();
  server.closeIdleConnections();
  await disconnectFromDatabase();
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
