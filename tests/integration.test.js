const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
let adminToken = '';
let userToken = '';

async function api(method, path, body, token) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json();
  return { status: res.status, data };
}

describe('Makale Öneri API Integration Tests', () => {

  describe('Health', () => {
    it('should return healthy status', async () => {
      const { status, data } = await api('GET', '/health');
      assert.strictEqual(status, 200);
      assert.strictEqual(data.status, 'healthy');
      assert.strictEqual(data.services.neo4j.status, 'ok');
      assert.strictEqual(data.services.mongodb.status, 'ok');
    });
  });

  describe('Auth', () => {
    it('should login admin', async () => {
      const { status, data } = await api('POST', '/auth/login', { email: 'admin@makale.dev', password: 'admin123' });
      assert.strictEqual(status, 200);
      assert.ok(data.token);
      adminToken = data.token;
    });

    it('should login test user', async () => {
      const { status, data } = await api('POST', '/auth/login', { email: 'test@makale.dev', password: 'test123' });
      assert.strictEqual(status, 200);
      assert.ok(data.token);
      userToken = data.token;
    });

    it('should reject invalid credentials', async () => {
      const { status } = await api('POST', '/auth/login', { email: 'bad@test.com', password: 'wrong' });
      assert.strictEqual(status, 401);
    });
  });

  describe('Search', () => {
    it('should search Turkish text', async () => {
      const { status, data } = await api('GET', '/search?q=derin+öğrenme');
      assert.strictEqual(status, 200);
      assert.ok(data.total >= 0);
      assert.ok(Array.isArray(data.results));
    });

    it('should filter by year', async () => {
      const { status, data } = await api('GET', '/search?q=yapay+zeka&year_min=2020');
      assert.strictEqual(status, 200);
      for (const r of data.results) {
        assert.ok(r.year >= 2020);
      }
    });
  });

  describe('Papers', () => {
    it('should add a new paper', async () => {
      const paper = {
        doi: '10.9999/test.2025.integration',
        title: 'Integration Test Makalesi',
        abstract: 'Bu bir test makalesidir.',
        keywords: ['test', 'entegrasyon'],
        authors: [{ orcid: '0000-0001-0000-1000', full_name: 'Test Author', affiliation: 'Test Uni' }],
        publication: { year: 2025, journal: 'beufbd' },
        references: [],
      };
      const { status, data } = await api('POST', '/papers', paper, userToken);
      assert.ok(status === 201 || status === 409); // 409 if already exists
    });

    it('should reject duplicate DOI', async () => {
      const paper = {
        doi: '10.9999/test.2025.integration',
        title: 'Duplicate Test',
        abstract: '',
        keywords: [],
        authors: [{ orcid: '0000-0001-0000-1000', full_name: 'Test', affiliation: '' }],
        publication: { year: 2025 },
        references: [],
      };
      const { status } = await api('POST', '/papers', paper, userToken);
      assert.strictEqual(status, 409);
    });

    it('should get similar papers', async () => {
      const { status, data } = await api('GET', '/papers/10.10007/beufbd.2020.0003/similar?k=5');
      assert.strictEqual(status, 200);
      assert.ok(Array.isArray(data.similar));
    });
  });

  describe('Authors', () => {
    it('should get author metrics', async () => {
      const { status, data } = await api('GET', '/authors/0000-0001-0000-1000/metrics');
      assert.ok(status === 200 || status === 404);
      if (status === 200) {
        assert.ok(typeof data.h_index === 'number');
        assert.ok(typeof data.i10_index === 'number');
      }
    });

    it('should get coauthors', async () => {
      const { status, data } = await api('GET', '/authors/0000-0001-0000-1000/coauthors');
      assert.ok(status === 200);
      assert.ok(Array.isArray(data.coauthors));
    });
  });

  describe('Admin GDS', () => {
    it('should run batch metrics', async () => {
      const { status, data } = await api('POST', '/admin/metrics/batch', {}, adminToken);
      assert.strictEqual(status, 200);
      assert.ok(data.authors_updated >= 0);
    });
  });

  describe('Recommendations', () => {
    it('should record a view', async () => {
      const { status } = await api('POST', '/users/me/viewed/10.10007/beufbd.2020.0003', {}, userToken);
      assert.ok(status === 200 || status === 404);
    });

    it('should get recommendations', async () => {
      const { status, data } = await api('GET', '/users/me/recommendations', null, userToken);
      assert.strictEqual(status, 200);
      assert.ok(Array.isArray(data.recommendations));
    });
  });
});
