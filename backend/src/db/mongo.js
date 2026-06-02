const { MongoClient } = require('mongodb');
const config = require('../config');
const logger = require('../utils/logger');

let client = null;
let db = null;

async function connect() {
  client = new MongoClient(config.mongo.url, {
    maxPoolSize: 50,
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
  });

  await client.connect();
  db = client.db(config.mongo.dbName);

  // Verify connectivity
  await db.admin().ping();
  logger.info('MongoDB connected successfully', { url: config.mongo.url });

  // Create indexes
  await initIndexes();

  return db;
}

async function initIndexes() {
  try {
    // Papers indexes
    await db.collection('papers').createIndex({ doi: 1 }, { unique: true });
    await db.collection('papers').createIndex({ paper_id: 1 }, { unique: true });
    await db.collection('papers').createIndex({ 'authors.orcid': 1 });
    await db.collection('papers').createIndex({ 'publication.year': -1 });
    await db.collection('papers').createIndex({ 'journal.dergipark_code': 1 });
    await db.collection('papers').createIndex({ language: 1 });
    await db.collection('papers').createIndex({ citations_count: -1 });

    // Text index for Turkish full-text search
    try {
      await db.collection('papers').createIndex(
        { title: 'text', abstract: 'text', keywords: 'text' },
        {
          default_language: 'turkish',
          weights: { title: 3, abstract: 1, keywords: 2 },
          name: 'text_search_turkish',
        }
      );
    } catch (e) {
      // Index might already exist
      if (!e.message.includes('already exists')) {
        logger.warn('Text index creation warning', { error: e.message });
      }
    }

    // Authors indexes
    await db.collection('authors').createIndex({ orcid: 1 }, { unique: true });
    await db.collection('authors').createIndex({ author_id: 1 }, { unique: true });
    await db.collection('authors').createIndex({ full_name: 1 });
    await db.collection('authors').createIndex({ 'metrics.h_index': -1 });

    // Users indexes
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    await db.collection('users').createIndex({ username: 1 }, { unique: true });

    logger.info('MongoDB indexes created successfully');
  } catch (err) {
    logger.warn('MongoDB index creation warning', { error: err.message });
  }
}

function getDb() {
  if (!db) throw new Error('MongoDB not connected');
  return db;
}

function getClient() {
  if (!client) throw new Error('MongoDB not connected');
  return client;
}

function collection(name) {
  return getDb().collection(name);
}

async function healthCheck() {
  try {
    await getDb().admin().ping();
    return { status: 'ok', type: 'mongodb' };
  } catch (err) {
    return { status: 'error', type: 'mongodb', error: err.message };
  }
}

async function close() {
  if (client) {
    await client.close();
    logger.info('MongoDB connection closed');
  }
}

module.exports = { connect, getDb, getClient, collection, healthCheck, close };
