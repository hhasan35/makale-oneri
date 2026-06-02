const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const neo = require('../db/neo');
const mongo = require('../db/mongo');
const logger = require('../utils/logger');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { paperSchema, validateDOI } = require('../utils/validators');

// POST /papers — Add new paper (dual DB)
router.post('/', authenticate, validate(paperSchema), async (req, res) => {
  const { doi, title, abstract, keywords, authors, publication, references, language, full_text_url, pdf_available } = req.body;

  // Saga: MongoDB first, then Neo4j. If Neo4j fails, rollback MongoDB.
  let mongoInserted = false;
  const paperId = `P-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

  try {
    // Step 1: MongoDB insert
    const paperDoc = {
      paper_id: paperId,
      doi,
      title,
      abstract: abstract || '',
      keywords: keywords || [],
      authors: authors.map((a, i) => ({
        author_id: `A-${a.orcid.replace(/-/g, '')}`,
        full_name: a.full_name,
        orcid: a.orcid,
        affiliation: a.affiliation || '',
        order: a.order || i + 1,
        corresponding: a.corresponding || false,
      })),
      journal: {
        name: publication.journal || '',
        dergipark_code: publication.journal || '',
      },
      publication: {
        year: publication.year,
        volume: publication.volume || null,
        issue: publication.issue || null,
        pages: publication.pages || '',
        published_at: publication.published_at ? new Date(publication.published_at) : new Date(),
      },
      references: references || [],
      references_count: (references || []).length,
      citations_count: 0,
      language: language || 'tr',
      full_text_url: full_text_url || '',
      pdf_available: pdf_available || false,
      created_at: new Date(),
    };

    await mongo.collection('papers').insertOne(paperDoc);
    mongoInserted = true;

    // Upsert authors in MongoDB
    for (const author of authors) {
      const authorId = `A-${author.orcid.replace(/-/g, '')}`;
      await mongo.collection('authors').updateOne(
        { orcid: author.orcid },
        {
          $setOnInsert: {
            author_id: authorId,
            orcid: author.orcid,
            full_name: author.full_name,
            affiliation: author.affiliation || '',
            department: '',
            title: '',
            email_hash: '',
            metrics: { h_index: 0, i10_index: 0, total_papers: 0, total_citations: 0, last_calculated: null },
            research_areas: [],
            created_at: new Date(),
          },
          $set: { full_name: author.full_name },
        },
        { upsert: true }
      );
    }

    // Step 2: Neo4j insert
    const neoSession = neo.getSession('WRITE');
    try {
      // Create Paper node
      await neoSession.run(
        `MERGE (p:Paper {doi: $doi})
         ON CREATE SET p.title = $title, p.year = $year, p.paper_id = $paperId,
                       p.journal_code = $journalCode, p.citations_count = 0, p.pagerank = 0.0
         ON MATCH SET p.title = $title`,
        { doi, title, year: neo.getDriver().int ? publication.year : publication.year, paperId, journalCode: publication.journal || '' }
      );

      // Create Author nodes and AUTHORED relationships
      for (const author of authors) {
        const authorId = `A-${author.orcid.replace(/-/g, '')}`;
        await neoSession.run(
          `MERGE (a:Author {orcid: $orcid})
           ON CREATE SET a.full_name = $name, a.author_id = $authorId, a.kurum = $affiliation
           MERGE (p:Paper {doi: $doi})
           MERGE (a)-[:AUTHORED {order: $order, corresponding: $corresponding}]->(p)`,
          {
            orcid: author.orcid,
            name: author.full_name,
            authorId,
            affiliation: author.affiliation || '',
            doi,
            order: author.order || 1,
            corresponding: author.corresponding || false,
          }
        );
      }

      // Create CITES relationships (only if target paper exists or create placeholder)
      for (const ref of (references || [])) {
        if (ref.doi === doi) continue; // Prevent self-citation cycle

        await neoSession.run(
          `MERGE (source:Paper {doi: $sourceDoi})
           MERGE (target:Paper {doi: $targetDoi})
           ON CREATE SET target.title = $targetTitle, target.year = $targetYear, target.paper_id = $targetPaperId
           MERGE (source)-[:CITES {year: $year}]->(target)`,
          {
            sourceDoi: doi,
            targetDoi: ref.doi,
            targetTitle: ref.title || 'Unknown',
            targetYear: ref.year || 0,
            targetPaperId: `P-ref-${ref.doi.replace(/[^a-zA-Z0-9]/g, '')}`,
            year: publication.year,
          }
        );
      }

      await neoSession.close();
    } catch (neoErr) {
      await neoSession.close();
      // Saga compensation: rollback MongoDB
      if (mongoInserted) {
        await mongo.collection('papers').deleteOne({ doi });
        logger.warn('Saga compensation: MongoDB paper deleted due to Neo4j failure', { doi });
      }
      throw neoErr;
    }

    logger.info('Paper added to both databases', { doi, paperId });
    res.status(201).json({
      message: 'Paper created successfully',
      paper_id: paperId,
      doi,
      databases: { mongodb: 'ok', neo4j: 'ok' },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Conflict', message: 'DOI already exists: ' + doi });
    }
    logger.error('Paper creation failed', { error: err.message, doi });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /papers/:doi — Paper detail
router.get('/:doi(*)', async (req, res) => {
  try {
    const doi = req.params.doi;
    if (!validateDOI(doi)) {
      return res.status(400).json({ error: 'Invalid DOI format' });
    }

    const paper = await mongo.collection('papers').findOne({ doi });
    if (!paper) {
      return res.status(404).json({ error: 'Paper not found', doi });
    }

    // Get citation count from Neo4j
    const neoSession = neo.getSession();
    try {
      const result = await neoSession.run(
        `MATCH (p:Paper {doi: $doi})
         OPTIONAL MATCH (p)<-[:CITES]-(citing:Paper)
         OPTIONAL MATCH (p)-[:CITES]->(cited:Paper)
         RETURN count(DISTINCT citing) AS cited_by_count, count(DISTINCT cited) AS references_count`,
        { doi }
      );
      if (result.records.length > 0) {
        const rec = result.records[0];
        paper.graph_stats = {
          cited_by_count: rec.get('cited_by_count').toNumber ? rec.get('cited_by_count').toNumber() : rec.get('cited_by_count'),
          references_count: rec.get('references_count').toNumber ? rec.get('references_count').toNumber() : rec.get('references_count'),
        };
      }
    } finally {
      await neoSession.close();
    }

    res.json(paper);
  } catch (err) {
    logger.error('Get paper failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// POST /papers/bulk-import — Bulk import papers
router.post('/bulk-import', authenticate, async (req, res) => {
  try {
    const { papers } = req.body;
    if (!papers || !Array.isArray(papers)) {
      return res.status(400).json({ error: 'papers array required' });
    }

    const results = { success: 0, failed: 0, errors: [] };
    const batchSize = 100;

    for (let i = 0; i < papers.length; i += batchSize) {
      const batch = papers.slice(i, i + batchSize);

      for (const paperData of batch) {
        try {
          const paperId = `P-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

          // MongoDB insert
          const paperDoc = {
            paper_id: paperId,
            doi: paperData.doi,
            title: paperData.title,
            abstract: paperData.abstract || '',
            keywords: paperData.keywords || [],
            authors: (paperData.authors || []).map((a, idx) => ({
              author_id: `A-${(a.orcid || '').replace(/-/g, '')}`,
              full_name: a.full_name,
              orcid: a.orcid || '',
              affiliation: a.affiliation || '',
              order: a.order || idx + 1,
              corresponding: a.corresponding || false,
            })),
            journal: {
              name: paperData.publication?.journal || '',
              dergipark_code: paperData.publication?.journal || '',
            },
            publication: {
              year: paperData.publication?.year || 2024,
              volume: paperData.publication?.volume || null,
              issue: paperData.publication?.issue || null,
              pages: paperData.publication?.pages || '',
              published_at: new Date(),
            },
            references: paperData.references || [],
            references_count: (paperData.references || []).length,
            citations_count: 0,
            language: paperData.language || 'tr',
            full_text_url: paperData.full_text_url || '',
            pdf_available: paperData.pdf_available || false,
            created_at: new Date(),
          };

          await mongo.collection('papers').insertOne(paperDoc);

          // Authors upsert
          for (const author of (paperData.authors || [])) {
            if (!author.orcid) continue;
            const authorId = `A-${author.orcid.replace(/-/g, '')}`;
            await mongo.collection('authors').updateOne(
              { orcid: author.orcid },
              {
                $setOnInsert: {
                  author_id: authorId, orcid: author.orcid, full_name: author.full_name,
                  affiliation: author.affiliation || '', department: '', title: '', email_hash: '',
                  metrics: { h_index: 0, i10_index: 0, total_papers: 0, total_citations: 0, last_calculated: null },
                  research_areas: [], created_at: new Date(),
                },
              },
              { upsert: true }
            );
          }

          // Neo4j insert
          const neoSession = neo.getSession('WRITE');
          try {
            await neoSession.run(
              `MERGE (p:Paper {doi: $doi})
               ON CREATE SET p.title = $title, p.year = $year, p.paper_id = $paperId, p.journal_code = $journalCode`,
              { doi: paperData.doi, title: paperData.title, year: paperData.publication?.year || 2024, paperId, journalCode: paperData.publication?.journal || '' }
            );

            for (const author of (paperData.authors || [])) {
              if (!author.orcid) continue;
              await neoSession.run(
                `MERGE (a:Author {orcid: $orcid})
                 ON CREATE SET a.full_name = $name, a.author_id = $authorId
                 MERGE (p:Paper {doi: $doi})
                 MERGE (a)-[:AUTHORED]->(p)`,
                { orcid: author.orcid, name: author.full_name, authorId: `A-${author.orcid.replace(/-/g, '')}`, doi: paperData.doi }
              );
            }

            for (const ref of (paperData.references || [])) {
              if (ref.doi === paperData.doi) continue;
              await neoSession.run(
                `MERGE (s:Paper {doi: $sDoi})
                 MERGE (t:Paper {doi: $tDoi})
                 ON CREATE SET t.title = $tTitle, t.year = $tYear, t.paper_id = $tPaperId
                 MERGE (s)-[:CITES]->(t)`,
                { sDoi: paperData.doi, tDoi: ref.doi, tTitle: ref.title || '', tYear: ref.year || 0, tPaperId: `P-ref-${ref.doi.replace(/[^a-zA-Z0-9]/g, '')}` }
              );
            }
          } finally {
            await neoSession.close();
          }

          results.success++;
        } catch (err) {
          results.failed++;
          results.errors.push({ doi: paperData.doi, error: err.message });
        }
      }
    }

    logger.info('Bulk import completed', results);
    res.json({ message: 'Bulk import completed', ...results });
  } catch (err) {
    logger.error('Bulk import failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /papers/:doi/similar — Co-citation similarity
router.get('/:doi(*)/similar', async (req, res) => {
  try {
    const doi = req.params.doi;
    const k = parseInt(req.query.k) || 10;

    const neoSession = neo.getSession();
    try {
      // Co-citation: papers that cite the same papers as this one
      const result = await neoSession.run(
        `MATCH (p:Paper {doi: $doi})-[:CITES]->(common:Paper)<-[:CITES]-(similar:Paper)
         WHERE similar <> p
         WITH similar, count(DISTINCT common) AS co_citations
         ORDER BY co_citations DESC
         LIMIT toInteger($k)
         RETURN similar.doi AS doi, similar.title AS title, co_citations`,
        { doi, k }
      );

      const similar = result.records.map((r) => ({
        doi: r.get('doi'),
        title: r.get('title'),
        co_citations: r.get('co_citations').toNumber ? r.get('co_citations').toNumber() : r.get('co_citations'),
      }));

      // Enrich with Jaccard similarity
      if (similar.length > 0) {
        const jaccardResult = await neoSession.run(
          `MATCH (p:Paper {doi: $doi})-[:CITES]->(cited1:Paper)
           WITH p, collect(id(cited1)) AS pCited
           UNWIND $similarDois AS sDoi
           MATCH (s:Paper {doi: sDoi})-[:CITES]->(cited2:Paper)
           WITH p, s, pCited, collect(id(cited2)) AS sCited
           WITH s.doi AS sDoi,
                toFloat(size([x IN pCited WHERE x IN sCited])) /
                CASE WHEN size(pCited + [x IN sCited WHERE NOT x IN pCited]) = 0 THEN 1
                     ELSE size(pCited + [x IN sCited WHERE NOT x IN pCited]) END AS jaccard
           RETURN sDoi, jaccard`,
          { doi, similarDois: similar.map((s) => s.doi) }
        );

        const jaccardMap = {};
        for (const r of jaccardResult.records) {
          jaccardMap[r.get('sDoi')] = r.get('jaccard');
        }

        for (const s of similar) {
          s.jaccard_similarity = jaccardMap[s.doi] ? parseFloat(jaccardMap[s.doi].toFixed(4)) : 0;
        }
      }

      res.json({ source_doi: doi, similar });
    } finally {
      await neoSession.close();
    }
  } catch (err) {
    logger.error('Similar papers query failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /papers/:doi/references — Reference tree
router.get('/:doi(*)/references', async (req, res) => {
  try {
    const doi = req.params.doi;
    const depth = Math.min(parseInt(req.query.depth) || 1, 3);

    const neoSession = neo.getSession();
    try {
      const result = await neoSession.run(
        `MATCH path = (p:Paper {doi: $doi})-[:CITES*1..${depth}]->(ref:Paper)
         WITH ref, length(path) AS distance
         RETURN DISTINCT ref.doi AS doi, ref.title AS title, ref.year AS year, min(distance) AS depth
         ORDER BY depth, ref.year DESC`,
        { doi }
      );

      const references = result.records.map((r) => ({
        doi: r.get('doi'),
        title: r.get('title'),
        year: r.get('year'),
        depth: r.get('depth').toNumber ? r.get('depth').toNumber() : r.get('depth'),
      }));

      res.json({ source_doi: doi, depth, references });
    } finally {
      await neoSession.close();
    }
  } catch (err) {
    logger.error('References query failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// GET /papers/:doi/cited-by — Who cites this paper
router.get('/:doi(*)/cited-by', async (req, res) => {
  try {
    const doi = req.params.doi;
    const depth = Math.min(parseInt(req.query.depth) || 1, 3);

    const neoSession = neo.getSession();
    try {
      const result = await neoSession.run(
        `MATCH path = (citing:Paper)-[:CITES*1..${depth}]->(p:Paper {doi: $doi})
         WITH citing, length(path) AS distance
         RETURN DISTINCT citing.doi AS doi, citing.title AS title, citing.year AS year, min(distance) AS depth
         ORDER BY depth, citing.year DESC`,
        { doi }
      );

      const citedBy = result.records.map((r) => ({
        doi: r.get('doi'),
        title: r.get('title'),
        year: r.get('year'),
        depth: r.get('depth').toNumber ? r.get('depth').toNumber() : r.get('depth'),
      }));

      res.json({ source_doi: doi, depth, cited_by: citedBy });
    } finally {
      await neoSession.close();
    }
  } catch (err) {
    logger.error('Cited-by query failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

module.exports = router;
