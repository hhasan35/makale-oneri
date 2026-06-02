require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',

  neo4j: {
    uri: process.env.NEO4J_URI || 'bolt://localhost:7687',
    user: process.env.NEO4J_USER || 'neo4j',
    password: process.env.NEO4J_PASSWORD || 'password123',
  },

  mongo: {
    url: process.env.MONGO_URL || 'mongodb://localhost:27017/papers?replicaSet=rs0&directConnection=true',
    dbName: 'papers',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'default-dev-secret',
    expiresIn: '24h',
  },

  admin: {
    email: process.env.ADMIN_EMAIL || 'admin@makale.dev',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },
};
