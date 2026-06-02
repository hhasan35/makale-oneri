const express = require('express');
const router = express.Router();
const neo = require('../db/neo');
const mongo = require('../db/mongo');
const logger = require('../utils/logger');
const { authenticate } = require('../middleware/auth');
const { validateDOI } = require('../utils/validators');

// All user routes require authentication
router.use(authenticate);

// POST /users/me/viewed/:doi — Record paper view
router.post('/me/viewed/:doi(*)', async (req, res) => {
  try {
    const doi = req.params.doi;
    if (!validateDOI(doi)) {
      return res.status(400).json({ error: 'Invalid DOI format' });
    }

    // Check paper exists
    const paper = await mongo.collection('papers').findOne({ doi }, { projection: { title: 1 } });
    if (!paper) {
      return res.status(404).json({ error: 'Paper not found', doi });
    }

    // Add to user's viewed papers (avoid duplicates, keep latest 100)
    await mongo.collection('users').updateOne(
      { user_id: req.user.user_id },
      {
        $pull: { viewed_papers: { doi } },
      }
    );

    await mongo.collection('users').updateOne(
      { user_id: req.user.user_id },
      {
        $push: {
          viewed_papers: {
            $each: [{ doi, title: paper.title, viewed_at: new Date() }],
            $position: 0,
            $slice: 100,
          },
        },
      }
    );

    logger.info('Paper viewed', { user: req.user.user_id, doi });
    res.json({ message: 'View recorded', doi });
  } catch (err) {
    logger.error('Record view failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /users/me/recommendations — Personalized recommendations
router.get('/me/recommendations', async (req, res) => {
  try {
    const user = await mongo.collection('users').findOne({ user_id: req.user.user_id });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const viewedPapers = user.viewed_papers || [];
    const viewedDois = viewedPapers.map((v) => v.doi);

    // If no history, return popular papers
    if (viewedDois.length === 0) {
      const popular = await mongo.collection('papers')
        .find({})
        .sort({ citations_count: -1 })
        .limit(20)
        .project({ doi: 1, title: 1, 'publication.year': 1, citations_count: 1 })
        .toArray();

      return res.json({
        based_on: 0,
        strategy: 'popular',
        recommendations: popular.map((p) => ({
          doi: p.doi,
          title: p.title,
          year: p.publication?.year,
          citations: p.citations_count || 0,
          reason: 'most_cited',
        })),
      });
    }

    // Use last 10 viewed papers for recommendations
    const recentDois = viewedDois.slice(0, 10);
    const recommendations = new Map();

    const neoSession = neo.getSession();
    try {
      // Strategy 1: Co-citation — papers citing same references
      const coCitationResult = await neoSession.run(
        `UNWIND $dois AS viewedDoi
         MATCH (viewed:Paper {doi: viewedDoi})-[:CITES]->(common:Paper)<-[:CITES]-(rec:Paper)
         WHERE NOT rec.doi IN $viewedDois AND rec <> viewed
         WITH rec, count(DISTINCT common) AS score
         ORDER BY score DESC
         LIMIT 15
         RETURN rec.doi AS doi, rec.title AS title, rec.year AS year, score, 'co_citation_pattern' AS reason`,
        { dois: recentDois, viewedDois }
      );

      for (const r of coCitationResult.records) {
        const doi = r.get('doi');
        if (!recommendations.has(doi)) {
          const toNum = (v) => (v && v.toNumber ? v.toNumber() : v);
          recommendations.set(doi, {
            doi,
            title: r.get('title'),
            year: r.get('year'),
            score: toNum(r.get('score')),
            reason: r.get('reason'),
          });
        }
      }

      // Strategy 2: Same author — papers by authors of viewed papers
      const authorResult = await neoSession.run(
        `UNWIND $dois AS viewedDoi
         MATCH (viewed:Paper {doi: viewedDoi})<-[:AUTHORED]-(a:Author)-[:AUTHORED]->(rec:Paper)
         WHERE NOT rec.doi IN $viewedDois
         WITH rec, count(DISTINCT a) AS author_overlap
         ORDER BY author_overlap DESC
         LIMIT 10
         RETURN rec.doi AS doi, rec.title AS title, rec.year AS year, author_overlap AS score, 'same_author' AS reason`,
        { dois: recentDois, viewedDois }
      );

      for (const r of authorResult.records) {
        const doi = r.get('doi');
        if (!recommendations.has(doi)) {
          const toNum = (v) => (v && v.toNumber ? v.toNumber() : v);
          recommendations.set(doi, {
            doi,
            title: r.get('title'),
            year: r.get('year'),
            score: toNum(r.get('score')),
            reason: r.get('reason'),
          });
        }
      }

      // Strategy 3: Cited-by — papers that cite the viewed papers
      const citedByResult = await neoSession.run(
        `UNWIND $dois AS viewedDoi
         MATCH (rec:Paper)-[:CITES]->(viewed:Paper {doi: viewedDoi})
         WHERE NOT rec.doi IN $viewedDois
         WITH rec, count(DISTINCT viewed) AS overlap
         ORDER BY overlap DESC
         LIMIT 10
         RETURN rec.doi AS doi, rec.title AS title, rec.year AS year, overlap AS score, 'cited_by_your_reading' AS reason`,
        { dois: recentDois, viewedDois }
      );

      for (const r of citedByResult.records) {
        const doi = r.get('doi');
        if (!recommendations.has(doi)) {
          const toNum = (v) => (v && v.toNumber ? v.toNumber() : v);
          recommendations.set(doi, {
            doi,
            title: r.get('title'),
            year: r.get('year'),
            score: toNum(r.get('score')),
            reason: r.get('reason'),
          });
        }
      }
    } finally {
      await neoSession.close();
    }

    // Sort by score and limit to 20
    const sorted = Array.from(recommendations.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    res.json({
      based_on: recentDois.length,
      strategy: 'personalized',
      recommendations: sorted,
    });
  } catch (err) {
    logger.error('Recommendations failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

module.exports = router;
