import { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { prepare } from '../db/index.js';
import { euclideanDistance } from '../utils/face.js';

const FACE_THRESHOLD = 0.6;

const registerSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(6),
  faceDescriptor: z.array(z.number()).length(128),
});

const loginFaceSchema = z.object({
  faceDescriptor: z.array(z.number()).length(128),
});

const loginPasswordSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

function validate<T>(schema: z.ZodSchema<T>, data: unknown, reply: FastifyReply): T | null {
  const result = schema.safeParse(data);
  if (!result.success) {
    const message = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    reply.status(400).send({ error: message });
    return null;
  }
  return result.data;
}

function issueTokens(app: FastifyInstance, userId: string, username: string) {
  const accessToken = app.jwt.sign({ sub: userId, username }, { expiresIn: '15m' });
  const refreshToken = randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  prepare('INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)').run(
    randomUUID(), userId, refreshToken, expiresAt
  );

  return { accessToken, refreshToken };
}

export default async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (req, reply) => {
    const body = validate(registerSchema, req.body, reply);
    if (!body) return;

    const existing = prepare('SELECT id FROM users WHERE username = ?').get(body.username);
    if (existing) {
      return reply.status(409).send({ error: 'Username already taken' });
    }

    const id = randomUUID();
    const hashed = await bcrypt.hash(body.password, 10);
    const now = new Date().toISOString();

    prepare(
      'INSERT INTO users (id, username, password, descriptor, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, body.username, hashed, JSON.stringify(body.faceDescriptor), now);

    const { accessToken, refreshToken } = issueTokens(app, id, body.username);

    return {
      accessToken,
      refreshToken,
      user: { id, username: body.username },
    };
  });

  app.post('/login', async (req, reply) => {
    const body = validate(loginFaceSchema, req.body, reply);
    if (!body) return;

    const rows = prepare(
      'SELECT id, username, descriptor FROM users WHERE descriptor IS NOT NULL'
    ).all() as { id: string; username: string; descriptor: string }[];

    if (rows.length === 0) {
      return reply.status(401).send({ error: 'No registered faces found' });
    }

    let bestMatch: { id: string; username: string; descriptor: number[] } | null = null;
    let bestDistance = Infinity;

    for (const row of rows) {
      const stored = JSON.parse(row.descriptor) as number[];
      const dist = euclideanDistance(body.faceDescriptor, stored);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestMatch = { id: row.id, username: row.username, descriptor: stored };
      }
    }

    if (!bestMatch || bestDistance > FACE_THRESHOLD) {
      return reply.status(401).send({ error: 'Face not recognized' });
    }

    const { accessToken, refreshToken } = issueTokens(app, bestMatch.id, bestMatch.username);

    return {
      accessToken,
      refreshToken,
      user: { id: bestMatch.id, username: bestMatch.username },
      faceDescriptor: bestMatch.descriptor,
    };
  });

  app.post('/login/password', async (req, reply) => {
    const body = validate(loginPasswordSchema, req.body, reply);
    if (!body) return;

    const row = prepare(
      'SELECT id, username, password, descriptor FROM users WHERE username = ?'
    ).get(body.username) as { id: string; username: string; password: string; descriptor: string | null } | undefined;

    if (!row) {
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(body.password, row.password);
    if (!valid) {
      return reply.status(401).send({ error: 'Invalid credentials' });
    }

    const { accessToken, refreshToken } = issueTokens(app, row.id, row.username);

    return {
      accessToken,
      refreshToken,
      user: { id: row.id, username: row.username },
      faceDescriptor: row.descriptor ? JSON.parse(row.descriptor) : null,
    };
  });

  app.post('/refresh', async (req, reply) => {
    const body = validate(refreshSchema, req.body, reply);
    if (!body) return;

    const row = prepare(
      `SELECT rt.id, rt.user_id, rt.expires_at, u.username
       FROM refresh_tokens rt
       JOIN users u ON rt.user_id = u.id
       WHERE rt.token = ?`
    ).get(body.refreshToken) as {
      id: string; user_id: string; expires_at: string; username: string;
    } | undefined;

    if (!row) {
      return reply.status(401).send({ error: 'Invalid refresh token' });
    }

    if (new Date(row.expires_at) < new Date()) {
      prepare('DELETE FROM refresh_tokens WHERE id = ?').run(row.id);
      return reply.status(401).send({ error: 'Refresh token expired' });
    }

    prepare('DELETE FROM refresh_tokens WHERE id = ?').run(row.id);

    const { accessToken, refreshToken } = issueTokens(app, row.user_id, row.username);

    return { accessToken, refreshToken };
  });

  app.get('/descriptor', { onRequest: [(app as any).authenticate] }, async (req) => {
    const { sub } = req.user as { sub: string };
    const row = prepare(
      'SELECT descriptor FROM users WHERE id = ?'
    ).get(sub) as { descriptor: string | null } | undefined;
    if (!row || !row.descriptor) {
      return { faceDescriptor: null };
    }
    return { faceDescriptor: JSON.parse(row.descriptor) };
  });

  app.get('/me', { onRequest: [(app as any).authenticate] }, async (req) => {
    const { sub } = req.user as { sub: string };
    const row = prepare(
      'SELECT id, username, created_at FROM users WHERE id = ?'
    ).get(sub) as { id: string; username: string; created_at: string } | undefined;

    if (!row) {
      return { error: 'User not found' };
    }

    return { user: { id: row.id, username: row.username, createdAt: row.created_at } };
  });

  app.post('/logout', async (req) => {
    const body = req.body as { refreshToken?: string } | undefined;
    if (body?.refreshToken) {
      prepare('DELETE FROM refresh_tokens WHERE token = ?').run(body.refreshToken);
    }
    return { success: true };
  });
}
