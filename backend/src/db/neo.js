const neo4j = require('neo4j-driver');
const config = require('../config');
const logger = require('../utils/logger');

let driver = null;

async function connect() {
  driver = neo4j.driver(
    config.neo4j.uri,
    neo4j.auth.basic(config.neo4j.user, config.neo4j.password),
    {
      maxConnectionPoolSize: 50,
      connectionAcquisitionTimeout: 10000,
      connectionTimeout: 5000,
    }
  );

  // Verify connectivity
  await driver.verifyConnectivity();
  logger.info('Neo4j connected successfully', { uri: config.neo4j.uri });

  // Run init constraints
  await initConstraints();

  return driver;
}

async function initConstraints() {
  const session = driver.session();
  try {
    const constraints = [
      'CREATE CONSTRAINT paper_doi_unique IF NOT EXISTS FOR (p:Paper) REQUIRE p.doi IS UNIQUE',
      'CREATE CONSTRAINT author_orcid_unique IF NOT EXISTS FOR (a:Author) REQUIRE a.orcid IS UNIQUE',
      'CREATE INDEX paper_year IF NOT EXISTS FOR (p:Paper) ON (p.year)',
      'CREATE INDEX paper_journal IF NOT EXISTS FOR (p:Paper) ON (p.journal_code)',
      'CREATE INDEX paper_id_idx IF NOT EXISTS FOR (p:Paper) ON (p.paper_id)',
      'CREATE INDEX author_id_idx IF NOT EXISTS FOR (a:Author) ON (a.author_id)',
    ];
    for (const c of constraints) {
      await session.run(c);
    }
    logger.info('Neo4j constraints and indexes created');
  } catch (err) {
    logger.warn('Neo4j constraint init warning', { error: err.message });
  } finally {
    await session.close();
  }
}

function getDriver() {
  if (!driver) throw new Error('Neo4j not connected');
  return driver;
}

function getSession(mode = 'READ') {
  const d = getDriver();
  return d.session({
    defaultAccessMode: mode === 'WRITE' ? neo4j.session.WRITE : neo4j.session.READ,
  });
}

async function healthCheck() {
  const session = getSession();
  try {
    const result = await session.run('RETURN 1 AS ok');
    return { status: 'ok', type: 'neo4j' };
  } catch (err) {
    return { status: 'error', type: 'neo4j', error: err.message };
  } finally {
    await session.close();
  }
}

async function close() {
  if (driver) {
    await driver.close();
    logger.info('Neo4j connection closed');
  }
}

module.exports = { connect, getDriver, getSession, healthCheck, close };
