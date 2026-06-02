const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const mongo = require('../db/mongo');
const config = require('../config');
const logger = require('../utils/logger');
const { validate } = require('../middleware/validate');
const { loginSchema, registerSchema } = require('../utils/validators');

// POST /auth/register
router.post('/register', validate(registerSchema), async (req, res) => {
  try {
    const { email, password, username, full_name, role } = req.body;
    const users = mongo.collection('users');

    // Check duplicates
    const existing = await users.findOne({ $or: [{ email }, { username }] });
    if (existing) {
      return res.status(409).json({ error: 'Conflict', message: 'Email or username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = {
      user_id: uuidv4(),
      email,
      username,
      full_name,
      password: hashedPassword,
      role: role || 'user',
      viewed_papers: [],
      created_at: new Date(),
    };

    await users.insertOne(user);
    logger.info('User registered', { email, username });

    const token = jwt.sign(
      { user_id: user.user_id, email, username, role: user.role },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    res.status(201).json({
      message: 'User registered successfully',
      user: { user_id: user.user_id, email, username, full_name, role: user.role },
      token,
    });
  } catch (err) {
    logger.error('Registration failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

// POST /auth/login
router.post('/login', validate(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = mongo.collection('users');

    const user = await users.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { user_id: user.user_id, email, username: user.username, role: user.role },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    logger.info('User logged in', { email });

    res.json({
      message: 'Login successful',
      user: { user_id: user.user_id, email, username: user.username, full_name: user.full_name, role: user.role },
      token,
    });
  } catch (err) {
    logger.error('Login failed', { error: err.message });
    res.status(500).json({ error: 'Internal error', message: err.message });
  }
});

module.exports = router;
