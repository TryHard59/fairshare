import { MongoMemoryServer } from 'mongodb-memory-server';

/**
 * One in-memory MongoDB for the whole run; each test file takes its own database on it. The
 * binary version is pinned in the root package.json so it matches the mongo:7 dev container.
 */
export default async function startTestDatabaseServer(project) {
  const server = await MongoMemoryServer.create();
  project.provide('mongoUri', server.getUri());
  return async () => {
    await server.stop();
  };
}
