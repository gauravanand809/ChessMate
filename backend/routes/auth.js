const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register
 * Register a new user account
 */
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Input validation
    if (!username || !email || !password) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Username, email, and password are required'
      });
    }

    // Password strength validation
    if (password.length < 6) {
      return res.status(400).json({
        error: 'Weak password',
        message: 'Password must be at least 6 characters long'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [
        { username: username.trim() },
        { email: email.trim().toLowerCase() }
      ]
    });

    if (existingUser) {
      const field = existingUser.username === username.trim() ? 'username' : 'email';
      return res.status(409).json({
        error: 'User already exists',
        message: `A user with this ${field} already exists`
      });
    }

    // Hash password with minimum 12 rounds as per requirements
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create new user
    const newUser = new User({
      username: username.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: passwordHash
    });

    // Save user to database
    const savedUser = await newUser.save();

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: savedUser._id,
        username: savedUser.username,
        rating: savedUser.rating
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Return success response with token and user info
    res.status(201).json({
      message: 'User registered successfully',
      token: token,
      user: {
        id: savedUser._id,
        username: savedUser.username,
        email: savedUser.email,
        rating: savedUser.rating,
        stats: savedUser.stats,
        createdAt: savedUser.createdAt
      }
    });

  } catch (error) {
    console.error('Registration error:', error);

    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        error: 'Validation failed',
        message: validationErrors.join(', ')
      });
    }

    // Handle duplicate key errors (shouldn't happen due to pre-check, but just in case)
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(409).json({
        error: 'Duplicate field',
        message: `A user with this ${field} already exists`
      });
    }

    // Generic server error
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to register user. Please try again later.'
    });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user and return JWT token
 */
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Input validation
    if (!username || !password) {
      return res.status(400).json({
        error: 'Missing credentials',
        message: 'Username and password are required'
      });
    }

    // Find user by username or email
    const user = await User.findOne({
      $or: [
        { username: username.trim() },
        { email: username.trim().toLowerCase() }
      ]
    });

    if (!user) {
      return res.status(401).json({
        error: 'Invalid credentials',
        message: 'Username or password is incorrect'
      });
    }

    // Compare password using bcrypt
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      return res.status(401).json({
        error: 'Invalid credentials',
        message: 'Username or password is incorrect'
      });
    }

    // Update last active timestamp
    user.lastActive = new Date();
    await user.save();

    // Generate JWT token for valid credentials
    const token = jwt.sign(
      {
        userId: user._id,
        username: user.username,
        rating: user.rating
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    // Return success response with token and user info
    res.status(200).json({
      message: 'Login successful',
      token: token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        rating: user.rating,
        stats: user.stats,
        lastActive: user.lastActive
      }
    });

  } catch (error) {
    console.error('Login error:', error);

    // Generic server error
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to authenticate user. Please try again later.'
    });
  }
});

/**
 * GET /api/auth/profile
 * Get current user profile (requires authentication)
 * This endpoint demonstrates the JWT middleware usage
 */
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    // User information is already available from the middleware
    res.status(200).json({
      message: 'Profile retrieved successfully',
      user: req.user
    });
  } catch (error) {
    console.error('Profile retrieval error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve profile. Please try again later.'
    });
  }
});

/**
 * GET /api/auth/verify
 * Verify if the current token is valid
 */
router.get('/verify', authenticateToken, (req, res) => {
  res.status(200).json({
    message: 'Token is valid',
    user: {
      id: req.user.id,
      username: req.user.username,
      rating: req.user.rating
    },
    tokenPayload: {
      iat: req.tokenPayload.iat,
      exp: req.tokenPayload.exp
    }
  });
});

module.exports = router;