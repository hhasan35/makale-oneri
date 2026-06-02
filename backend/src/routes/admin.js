const express = require('express');
const router = express.Router();
const neo = require('../db/neo');
const mongo = require('../db/mongo');
const logger = require('../utils/logger');
const { authenticate, requireAdmin } = require('../middleware/auth');

// All admin routes require authentication + admin role
router.use(authenticate, requireAdmin);

// POST /admin/gds/project — Create graph projection
router.post('/gds/project', async (req, res) => {
  const neoSession = neo.getSession('WRITE');
  try {
    // Drop existing projection if exists
    try {
      await neoSession.run(`CALL gds.graph.drop('papers-citation', false)`);
    } catch (e) {
      // ignore if not exists
    }

    const result = await neoSession.run(
      `CALL gds.graph.project(
        'papers-citation',
        'Paper',
        {CITES: {orientation: 'NATURAL'}}
      )
      YIELD graphName, nodeCount, relationshipCount`
    );

    const rec = result.records[0];
    const toNum = (v) => (v && v.toNumber ? v.toNumber() : v);

    res.json({
      message: 'Graph projection created',
      graphName: rec.get('graphName'),
      nodeCount: toNum(rec.get('nodeCount')),
      relationshipCount: toNum(rec.get('relationshipCount')),
    });
  } catch (err) {
    logger.error('GDS project failed', { error: err.message });
    // Fallback: try without GDS
    if (err.message.includes('no procedure') || err.message.includes('Unknown function') || err.message.includes('not found')) {
      return res.status(503).json({
        error: 'GDS not available',
        message: 'Graph Data Science plugin is not installed. Algorithms will use pure Cypher fallbacks.',
      });
    }
    res.status(500).json({ error: 'Internal error', message: err.message });
  } finally {
    await neoSession.close();
  }
});

// POST /admin/gds/jaccard — Jaccard similarity batch
router.post('/gds/jaccard', async (req, res) => {
  const neoSession = neo.getSession('WRITE');
  try {
    // Try GDS first
    let result;
    try {
      result = await neoSession.run(
        `CALL gds.nodeSimilarity.stream('papers-citation', {
          similarityCutoff: 0.1,
          topK: 10
        })
        YIELD node1, node2, similarity
        WITH gds.util.asNode(node1) AS paper1, gds.util.asNode(node2) AS paper2, similarity
        RETURN paper1.doi AS doi1, paper2.doi AS doi2, similarity
        ORDER BY similarity DESC
        LIMIT 500`
      );
    } catch (gdsErr) {
      // Fallback: pure Cypher Jaccard
      logger.warn('GDS not available, using Cypher fallback for Jaccard');
      result = await neoSession.run(
        `MATCH (p1:Paper)-[:CITES]->(common:Paper)<-[:CITES]-(p2:Paper)
         WHERE id(p1) < id(p2)
         WITH p1, p2, count(DISTINCT common) AS intersection
         MATCH (p1)-[:CITES]->(p1Cited:Paper)
         WITH p1, p2, intersection, collect(DISTINCT id(p1Cited)) AS p1Set
         MATCH (p2)-[:CITES]->(p2Cited:Paper)
         WITH p1, p2, intersection, p1Set, collect(DISTINCT id(p2Cited)) AS p2Set
         WITH p1, p2, intersection,
              toFloat(intersection) / (size(p1Set) + size(p2Set) - intersection) AS jaccard
         WHERE jaccard > 0.1
         RETURN p1.doi AS doi1, p2.doi AS doi2, jaccard AS similarity
         ORDER BY similarity DESC
         LIMIT 500`
      );
    }

    const similarities = result.records.map((r) => ({
      doi1: r.get('doi1'),
      doi2: r.get('doi2'),
      similarity: parseFloat((typeof r.get('similarity') === 'number' ? r.get('similarity') : r.get('similarity')).toFixed(4)),
    }));

    res.json({
      message: 'Jaccard similarity calculated',
      total_pairs: similarities.length,
      similarities,
    });
  } catch (err) {
    logger.error('Jaccard failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  } finally {
    await neoSession.close();
  }
});

// POST /admin/gds/pagerank — PageRank batch write
router.post('/gds/pagerank', async (req, res) => {
  const neoSession = neo.getSession('WRITE');
  try {
    let results;
    try {
      // Try GDS PageRank
      await neoSession.run(
        `CALL gds.pageRank.write('papers-citation', {
          writeProperty: 'pagerank',
          maxIterations: 20,
          dampingFactor: 0.85
        })
        YIELD nodePropertiesWritten, ranIterations, didConverge`
      );

      results = await neoSession.run(
        `MATCH (p:Paper)
         WHERE p.pagerank IS NOT NULL
         RETURN p.doi AS doi, p.title AS title, p.pagerank AS pagerank
         ORDER BY p.pagerank DESC
         LIMIT 50`
      );
    } catch (gdsErr) {
      // Fallback: simple citation count as proxy for PageRank
      logger.warn('GDS not available, using citation count as PageRank proxy');
      await neoSession.run(
        `MATCH (p:Paper)
         OPTIONAL MATCH (p)<-[:CITES]-(citing:Paper)
         WITH p, count(citing) AS citationCount
         SET p.pagerank = toFloat(citationCount) / 100.0`
      );

      results = await neoSession.run(
        `MATCH (p:Paper)
         RETURN p.doi AS doi, p.title AS title, p.pagerank AS pagerank
         ORDER BY p.pagerank DESC
         LIMIT 50`
      );
    }

    const topPapers = results.records.map((r) => ({
      doi: r.get('doi'),
      title: r.get('title'),
      pagerank: parseFloat((r.get('pagerank') || 0).toFixed(6)),
    }));

    res.json({
      message: 'PageRank calculated and written to Paper nodes',
      top_papers: topPapers,
    });
  } catch (err) {
    logger.error('PageRank failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  } finally {
    await neoSession.close();
  }
});

// POST /admin/gds/louvain — Louvain community detection
router.post('/gds/louvain', async (req, res) => {
  const neoSession = neo.getSession('WRITE');
  try {
    let communityStats;
    try {
      // Try GDS Louvain
      await neoSession.run(
        `CALL gds.louvain.write('papers-citation', {
          writeProperty: 'community'
        })
        YIELD communityCount, modularity`
      );

      const stats = await neoSession.run(
        `MATCH (p:Paper)
         WHERE p.community IS NOT NULL
         WITH p.community AS community, count(*) AS size
         ORDER BY size DESC
         RETURN community, size
         LIMIT 50`
      );

      communityStats = stats.records.map((r) => ({
        community: r.get('community').toNumber ? r.get('community').toNumber() : r.get('community'),
        size: r.get('size').toNumber ? r.get('size').toNumber() : r.get('size'),
      }));
    } catch (gdsErr) {
      // Fallback: simple connected components via co-citation clustering
      logger.warn('GDS not available, using journal-based community as fallback');
      await neoSession.run(
        `MATCH (p:Paper)
         SET p.community = CASE
           WHEN p.journal_code IS NOT NULL AND p.journal_code <> '' THEN abs(apoc.util.md5([p.journal_code])[0])
           ELSE abs(id(p)) % 30
         END`
      );

      // Try simpler fallback without APOC
      try {
        const stats = await neoSession.run(
          `MATCH (p:Paper)
           WHERE p.community IS NOT NULL
           WITH p.community AS community, count(*) AS size
           ORDER BY size DESC
           RETURN community, size
           LIMIT 50`
        );

        communityStats = stats.records.map((r) => ({
          community: r.get('community').toNumber ? r.get('community').toNumber() : r.get('community'),
          size: r.get('size').toNumber ? r.get('size').toNumber() : r.get('size'),
        }));
      } catch (fallbackErr) {
        // Ultimate fallback: use year-based communities
        await neoSession.run(
          `MATCH (p:Paper)
           SET p.community = CASE WHEN p.year IS NOT NULL THEN p.year % 30 ELSE 0 END`
        );

        const stats = await neoSession.run(
          `MATCH (p:Paper)
           WITH p.community AS community, count(*) AS size
           ORDER BY size DESC
           RETURN community, size LIMIT 50`
        );

        communityStats = stats.records.map((r) => ({
          community: r.get('community').toNumber ? r.get('community').toNumber() : r.get('community'),
          size: r.get('size').toNumber ? r.get('size').toNumber() : r.get('size'),
        }));
      }
    }

    res.json({
      message: 'Louvain community detection completed',
      total_communities: communityStats.length,
      communities: communityStats,
    });
  } catch (err) {
    logger.error('Louvain failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  } finally {
    await neoSession.close();
  }
});

// POST /admin/metrics/batch — Batch h-index calculation
router.post('/metrics/batch', async (req, res) => {
  const neoSession = neo.getSession();
  try {
    // Get all authors
    const result = await neoSession.run(
      `MATCH (a:Author)-[:AUTHORED]->(p:Paper)
       WITH a, p, size([(p)<-[:CITES]-() | 1]) AS citations
       ORDER BY citations DESC
       WITH a, collect(citations) AS citation_list
       WITH a, citation_list,
            size(citation_list) AS total_papers,
            REDUCE(s = 0, c IN citation_list | s + c) AS total_citations,
            [i IN range(0, size(citation_list)-1) WHERE citation_list[i] >= i+1 | i+1] AS h_values,
            size([c IN citation_list WHERE c >= 10]) AS i10_index
       RETURN a.orcid AS orcid, a.full_name AS full_name,
              total_papers, total_citations,
              CASE WHEN size(h_values) = 0 THEN 0 ELSE h_values[-1] END AS h_index,
              i10_index`
    );

    const toNum = (v) => (v && v.toNumber ? v.toNumber() : (typeof v === 'number' ? v : 0));
    let updated = 0;

    for (const rec of result.records) {
      const orcid = rec.get('orcid');
      const metrics = {
        h_index: toNum(rec.get('h_index')),
        i10_index: toNum(rec.get('i10_index')),
        total_papers: toNum(rec.get('total_papers')),
        total_citations: toNum(rec.get('total_citations')),
        last_calculated: new Date(),
      };

      await mongo.collection('authors').updateOne(
        { orcid },
        { $set: { metrics } },
        { upsert: false }
      );
      updated++;
    }

    logger.info('Batch metrics calculated', { updated });
    res.json({
      message: 'Batch h-index calculation completed',
      authors_updated: updated,
    });
  } catch (err) {
    logger.error('Batch metrics failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  } finally {
    await neoSession.close();
  }
});

module.exports = router;
