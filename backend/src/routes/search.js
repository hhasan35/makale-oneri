const express = require('express');
const router = express.Router();
const mongo = require('../db/mongo');
const logger = require('../utils/logger');
const { validateQuery } = require('../middleware/validate');
const { searchSchema } = require('../utils/validators');

// GET /search — Full-text search with Turkish analyzer
router.get('/', validateQuery(searchSchema), async (req, res) => {
  try {
    const { q, year_min, year_max, journal, author, language, sort, limit, offset } = req.query;

    // Build query
    const query = { $text: { $search: q } };
    const filters = {};

    if (year_min || year_max) {
      filters['publication.year'] = {};
      if (year_min) filters['publication.year'].$gte = parseInt(year_min);
      if (year_max) filters['publication.year'].$lte = parseInt(year_max);
    }

    if (journal) {
      filters['journal.dergipark_code'] = journal;
    }

    if (author) {
      filters['authors.full_name'] = { $regex: author, $options: 'i' };
    }

    if (language) {
      filters.language = language;
    }

    const combinedQuery = { ...query, ...filters };

    // Sort options
    let sortObj = {};
    switch (sort) {
      case 'year':
        sortObj = { 'publication.year': -1 };
        break;
      case 'citations':
        sortObj = { citations_count: -1 };
        break;
      case 'score':
      default:
        sortObj = { score: { $meta: 'textScore' }, citations_count: -1 };
        break;
    }

    // Execute query
    const [results, total] = await Promise.all([
      mongo.collection('papers')
        .find(combinedQuery, { score: { $meta: 'textScore' } })
        .sort(sortObj)
        .skip(parseInt(offset) || 0)
        .limit(parseInt(limit) || 20)
        .project({
          doi: 1,
          title: 1,
          abstract: 1,
          keywords: 1,
          authors: 1,
          'publication.year': 1,
          'journal.name': 1,
          citations_count: 1,
          language: 1,
          score: { $meta: 'textScore' },
        })
        .toArray(),
      mongo.collection('papers').countDocuments(combinedQuery),
    ]);

    res.json({
      query: q,
      total,
      limit: parseInt(limit) || 20,
      offset: parseInt(offset) || 0,
      results: results.map((r) => ({
        doi: r.doi,
        title: r.title,
        abstract: r.abstract ? r.abstract.substring(0, 200) + '...' : '',
        keywords: r.keywords,
        authors: r.authors?.map((a) => a.full_name) || [],
        year: r.publication?.year,
        journal: r.journal?.name,
        citations: r.citations_count || 0,
        score: parseFloat((r.score || 0).toFixed(2)),
        language: r.language,
      })),
    });
  } catch (err) {
    logger.error('Search failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

module.exports = router;
