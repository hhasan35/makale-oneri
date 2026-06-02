const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const logger = require('./utils/logger');
const neo = require('./db/neo');
const mongo = require('./db/mongo');

// Routes
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const paperRoutes = require('./routes/papers');
const authorRoutes = require('./routes/authors');
const searchRoutes = require('./routes/search');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/users');

const app = express();

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl}`, {
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
    });
  });
  next();
});

// Routes
app.use('/health', healthRoutes);
app.use('/auth', authRoutes);
app.use('/papers', paperRoutes);
app.use('/authors', authorRoutes);
app.use('/search', searchRoutes);
app.use('/admin', adminRoutes);
app.use('/users', userRoutes);

// Root — serve dashboard HTML
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found', message: `Route ${req.method} ${req.path} not found` });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

// Startup
async function start() {
  try {
    // Connect to databases
    logger.info('Connecting to databases...');
    await neo.connect();
    await mongo.connect();

    // Create admin user if not exists
    const bcrypt = require('bcryptjs');
    const users = mongo.collection('users');
    const existingAdmin = await users.findOne({ email: config.admin.email });
    if (!existingAdmin) {
      const hashedPassword = await bcrypt.hash(config.admin.password, 10);
      await users.insertOne({
        user_id: 'admin-001',
        email: config.admin.email,
        username: 'admin',
        full_name: 'System Admin',
        password: hashedPassword,
        role: 'admin',
        viewed_papers: [],
        created_at: new Date(),
      });
      logger.info('Admin user created', { email: config.admin.email });
    }

    // Start server
    app.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`, { env: config.nodeEnv });
    });
  } catch (err) {
    logger.error('Startup failed', { error: err.message });
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown(signal) {
  logger.info(`${signal} received, shutting down gracefully...`);
  try {
    await neo.close();
    await mongo.close();
    logger.info('All connections closed');
    process.exit(0);
  } catch (err) {
    logger.error('Shutdown error', { error: err.message });
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { error: err.message, stack: err.stack });
  shutdown('uncaughtException');
});
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { reason: reason?.message || reason });
});

start();

module.exports = app;
