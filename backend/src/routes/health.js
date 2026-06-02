const express = require('express');
const router = express.Router();
const neo = require('../db/neo');
const mongo = require('../db/mongo');
const logger = require('../utils/logger');

// GET /health — Dual DB health check
router.get('/', async (req, res) => {
  try {
    const [neoHealth, mongoHealth] = await Promise.all([
      neo.healthCheck(),
      mongo.healthCheck(),
    ]);

    const allOk = neoHealth.status === 'ok' && mongoHealth.status === 'ok';

    res.status(allOk ? 200 : 503).json({
      status: allOk ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        neo4j: neoHealth,
        mongodb: mongoHealth,
      },
    });
  } catch (err) {
    logger.error('Health check failed', { error: err.message });
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: err.message,
    });
  }
});

module.exports = router;
