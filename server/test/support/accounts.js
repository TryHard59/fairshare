import request from 'supertest';
import { expect } from 'vitest';

export const TEST_PASSWORD = 'correct horse battery';

export function emailFor(name) {
  return `${name.toLowerCase().replaceAll(' ', '.')}@example.com`;
}

/**
 * Registers a person through the API and returns their account together with an agent that
 * carries their session cookie, ready to make requests as them.
 */
export async function signUp(app, name) {
  const agent = request.agent(app);
  const response = await agent
    .post('/api/auth/register')
    .send({ name, email: emailFor(name), password: TEST_PASSWORD });
  expect(response.status).toBe(201);
  return { agent, user: response.body.data };
}
