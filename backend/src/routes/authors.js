const express = require('express');
const router = express.Router();
const neo = require('../db/neo');
const mongo = require('../db/mongo');
const logger = require('../utils/logger');
const { validateORCID } = require('../utils/validators');

// GET /authors/:orcid — Author profile
router.get('/:orcid', async (req, res) => {
  try {
    const { orcid } = req.params;
    if (!validateORCID(orcid)) {
      return res.status(400).json({ error: 'Invalid ORCID format. Expected: 0000-0000-0000-000X' });
    }

    const author = await mongo.collection('authors').findOne({ orcid });
    if (!author) {
      return res.status(404).json({ error: 'Author not found', orcid });
    }

    // Get paper count from Neo4j
    const neoSession = neo.getSession();
    try {
      const result = await neoSession.run(
        `MATCH (a:Author {orcid: $orcid})-[:AUTHORED]->(p:Paper)
         RETURN count(p) AS paper_count`,
        { orcid }
      );
      if (result.records.length > 0) {
        author.graph_paper_count = result.records[0].get('paper_count').toNumber
          ? result.records[0].get('paper_count').toNumber()
          : result.records[0].get('paper_count');
      }
    } finally {
      await neoSession.close();
    }

    res.json(author);
  } catch (err) {
    logger.error('Get author failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /authors/:orcid/metrics — Live h-index calculation
router.get('/:orcid/metrics', async (req, res) => {
  try {
    const { orcid } = req.params;
    if (!validateORCID(orcid)) {
      return res.status(400).json({ error: 'Invalid ORCID format' });
    }

    const neoSession = neo.getSession();
    try {
      // Calculate h-index using Cypher
      const result = await neoSession.run(
        `MATCH (a:Author {orcid: $orcid})-[:AUTHORED]->(p:Paper)
         WITH a, p, size([(p)<-[:CITES]-() | 1]) AS citations
         ORDER BY citations DESC
         WITH a, collect(citations) AS citation_list
         WITH a, citation_list,
              size(citation_list) AS total_papers,
              REDUCE(s = 0, c IN citation_list | s + c) AS total_citations,
              [i IN range(0, size(citation_list)-1) WHERE citation_list[i] >= i+1 | i+1] AS h_values,
              size([c IN citation_list WHERE c >= 10]) AS i10_index
         RETURN a.full_name AS full_name,
                a.orcid AS orcid,
                total_papers,
                total_citations,
                CASE WHEN size(h_values) = 0 THEN 0 ELSE h_values[-1] END AS h_index,
                i10_index`,
        { orcid }
      );

      if (result.records.length === 0) {
        return res.status(404).json({ error: 'Author not found in citation graph', orcid });
      }

      const rec = result.records[0];
      const toNum = (v) => (v && v.toNumber ? v.toNumber() : (typeof v === 'number' ? v : 0));

      const metrics = {
        orcid: rec.get('orcid'),
        full_name: rec.get('full_name'),
        h_index: toNum(rec.get('h_index')),
        i10_index: toNum(rec.get('i10_index')),
        total_papers: toNum(rec.get('total_papers')),
        total_citations: toNum(rec.get('total_citations')),
        last_calculated: new Date().toISOString(),
      };

      // Update MongoDB snapshot
      await mongo.collection('authors').updateOne(
        { orcid },
        {
          $set: {
            'metrics.h_index': metrics.h_index,
            'metrics.i10_index': metrics.i10_index,
            'metrics.total_papers': metrics.total_papers,
            'metrics.total_citations': metrics.total_citations,
            'metrics.last_calculated': new Date(),
          },
        }
      );

      res.json(metrics);
    } finally {
      await neoSession.close();
    }
  } catch (err) {
    logger.error('Metrics calculation failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /authors/:orcid/coauthors — Co-authorship network
router.get('/:orcid/coauthors', async (req, res) => {
  try {
    const { orcid } = req.params;
    if (!validateORCID(orcid)) {
      return res.status(400).json({ error: 'Invalid ORCID format' });
    }

    const neoSession = neo.getSession();
    try {
      const result = await neoSession.run(
        `MATCH (a:Author {orcid: $orcid})-[:AUTHORED]->(p:Paper)<-[:AUTHORED]-(coauthor:Author)
         WHERE coauthor <> a
         WITH coauthor, count(DISTINCT p) AS joint_papers, collect(DISTINCT p.title) AS paper_titles
         ORDER BY joint_papers DESC
         RETURN coauthor.orcid AS orcid, coauthor.full_name AS full_name,
                joint_papers, paper_titles[0..5] AS sample_papers`,
        { orcid }
      );

      const coauthors = result.records.map((r) => ({
        orcid: r.get('orcid'),
        full_name: r.get('full_name'),
        joint_papers: r.get('joint_papers').toNumber ? r.get('joint_papers').toNumber() : r.get('joint_papers'),
        sample_papers: r.get('sample_papers'),
      }));

      res.json({ author_orcid: orcid, coauthors });
    } finally {
      await neoSession.close();
    }
  } catch (err) {
    logger.error('Coauthors query failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /authors/:orcid/papers — Author's papers
router.get('/:orcid/papers', async (req, res) => {
  try {
    const { orcid } = req.params;
    if (!validateORCID(orcid)) {
      return res.status(400).json({ error: 'Invalid ORCID format' });
    }

    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    const papers = await mongo.collection('papers')
      .find({ 'authors.orcid': orcid })
      .sort({ 'publication.year': -1 })
      .skip(offset)
      .limit(limit)
      .toArray();

    const total = await mongo.collection('papers').countDocuments({ 'authors.orcid': orcid });

    res.json({ orcid, total, limit, offset, papers });
  } catch (err) {
    logger.error('Author papers query failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

module.exports = router;
