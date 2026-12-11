import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { emailFor, signUp } from './support/accounts.js';
import { useTestDatabase } from './support/database.js';

useTestDatabase();

let app;

beforeEach(() => {
  app = createApp();
});

async function createGroup(agent, name = 'Flat 4B') {
  const response = await agent.post('/api/groups').send({ name });
  expect(response.status).toBe(201);
  return response.body.data;
}

describe('POST /api/groups and GET /api/groups', () => {
  it('creates a group with its creator as the only member', async () => {
    const { agent, user } = await signUp(app, 'Asha Rao');

    const response = await agent.post('/api/groups').send({ name: '  Flat 4B ' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{24}$/),
      name: 'Flat 4B',
      createdBy: user.id,
      members: [{ id: user.id, name: 'Asha Rao', email: 'asha.rao@example.com' }],
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
  });

  it('lists only the groups the caller belongs to', async () => {
    const asha = await signUp(app, 'Asha Rao');
    const rohan = await signUp(app, 'Rohan Mehta');
    await createGroup(asha.agent, 'Flat 4B');
    await createGroup(rohan.agent, 'Goa trip');

    const response = await asha.agent.get('/api/groups');

    expect(response.status).toBe(200);
    expect(response.body.data.map((group) => group.name)).toEqual(['Flat 4B']);
  });

  it('reports an invalid name next to the field', async () => {
    const { agent } = await signUp(app, 'Asha Rao');

    const response = await agent.post('/api/groups').send({ name: 'X' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { path: 'name', message: 'Use at least 2 characters.' },
    ]);
  });

  it('requires a session', async () => {
    const response = await request(app).get('/api/groups');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('GET /api/groups/:groupId', () => {
  it('returns the group with its members to a member', async () => {
    const { agent, user } = await signUp(app, 'Asha Rao');
    const group = await createGroup(agent);

    const response = await agent.get(`/api/groups/${group.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.members).toEqual([
      { id: user.id, name: 'Asha Rao', email: 'asha.rao@example.com' },
    ]);
  });

  it('refuses a non-member with 403 and reveals nothing about the group', async () => {
    const asha = await signUp(app, 'Asha Rao');
    const kabir = await signUp(app, 'Kabir Shah');
    const group = await createGroup(asha.agent, 'Secret Flat');

    const response = await kabir.agent.get(`/api/groups/${group.id}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(response.body)).not.toContain('Secret Flat');
  });

  it('answers 404 for a group that does not exist', async () => {
    const { agent } = await signUp(app, 'Asha Rao');

    const response = await agent.get(`/api/groups/${new Types.ObjectId()}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('answers 400 INVALID_ID for a malformed id', async () => {
    const { agent } = await signUp(app, 'Asha Rao');

    const response = await agent.get('/api/groups/not-an-id');

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'INVALID_ID',
      message: 'The groupId in the URL is not a valid id.',
    });
  });
});

describe('POST /api/groups/:groupId/members', () => {
  it('adds a registered person by email, who can then open the group', async () => {
    const asha = await signUp(app, 'Asha Rao');
    const rohan = await signUp(app, 'Rohan Mehta');
    const group = await createGroup(asha.agent);

    const response = await asha.agent
      .post(`/api/groups/${group.id}/members`)
      .send({ email: ' Rohan.Mehta@Example.com ' });

    expect(response.status).toBe(200);
    expect(response.body.data.members.map((member) => member.name)).toEqual([
      'Asha Rao',
      'Rohan Mehta',
    ]);
    expect((await rohan.agent.get(`/api/groups/${group.id}`)).status).toBe(200);
  });

  it('reports an email with no account next to the email field', async () => {
    const { agent } = await signUp(app, 'Asha Rao');
    const group = await createGroup(agent);

    const response = await agent
      .post(`/api/groups/${group.id}/members`)
      .send({ email: 'stranger@example.com' });

    expect(response.status).toBe(404);
    expect(response.body.error.details).toEqual([
      {
        path: 'email',
        message: 'No FairShare account uses that email. Ask them to sign up first.',
      },
    ]);
  });

  it('reports someone who is already a member with 409', async () => {
    const asha = await signUp(app, 'Asha Rao');
    await signUp(app, 'Rohan Mehta');
    const group = await createGroup(asha.agent);
    const addRohan = () =>
      asha.agent.post(`/api/groups/${group.id}/members`).send({ email: emailFor('Rohan Mehta') });
    await addRohan();

    const response = await addRohan();

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'Rohan Mehta is already a member of this group.',
    });
  });

  it('lets only members add people', async () => {
    const asha = await signUp(app, 'Asha Rao');
    const kabir = await signUp(app, 'Kabir Shah');
    const group = await createGroup(asha.agent);

    const response = await kabir.agent
      .post(`/api/groups/${group.id}/members`)
      .send({ email: emailFor('Kabir Shah') });

    expect(response.status).toBe(403);
  });

  it('adds a person only once when two requests race', async () => {
    const asha = await signUp(app, 'Asha Rao');
    await signUp(app, 'Rohan Mehta');
    const group = await createGroup(asha.agent);
    const addRohan = () =>
      asha.agent.post(`/api/groups/${group.id}/members`).send({ email: emailFor('Rohan Mehta') });

    const responses = await Promise.all([addRohan(), addRohan()]);

    expect(responses.map((response) => response.status).sort((a, b) => a - b)).toEqual([200, 409]);
    const detail = await asha.agent.get(`/api/groups/${group.id}`);
    expect(detail.body.data.members).toHaveLength(2);
  });
});
