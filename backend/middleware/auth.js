const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * JWT Authentication Middleware
 * Verifies JWT tokens in Authorization header and extracts user information
 */
const authenticateToken = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') 
      ? authHeader.substring(7) // Remove 'Bearer ' prefix
      : null;

    // Check if token exists
    if (!token) {
      return res.status(401).json({
        error: 'Access denied',
        message: 'No token provided. Please log in to access this resource.'
      });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get user from database to ensure they still exist and get latest data
    const user = await User.findById(decoded.userId).select('-passwordHash');

    if (!user) {
      return res.status(401).json({
        error: 'Invalid token',
        message: 'User associated with this token no longer exists.'
      });
    }

    // Add user information to request object
    req.user = {
      id: user._id,
      userId: user._id, // For backward compatibility
      username: user.username,
      email: user.email,
      rating: user.rating,
      stats: user.stats,
      createdAt: user.createdAt,
      lastActive: user.lastActive
    };

    // Add token payload for additional info if needed
    req.tokenPayload = decoded;

    next();

  } catch (error) {
    console.error('Authentication error:', error);

    // Handle specific JWT errors
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Token expired',
        message: 'Your session has expired. Please log in again.'
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Invalid token',
        message: 'The provided token is invalid. Please log in again.'
      });
    }

    if (error.name === 'NotBeforeError') {
      return res.status(401).json({
        error: 'Token not active',
        message: 'Token is not active yet.'
      });
    }

    // Generic authentication error
    res.status(401).json({
      error: 'Authentication failed',
      message: 'Failed to authenticate token. Please log in again.'
    });
  }
};

/**
 * Optional Authentication Middleware
 * Similar to authenticateToken but doesn't fail if no token is provided
 * Useful for endpoints that work for both authenticated and unauthenticated users
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') 
      ? authHeader.substring(7)
      : null;

    if (!token) {
      // No token provided, continue without user info
      req.user = null;
      return next();
    }

    // If token is provided, verify it
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-passwordHash');

    if (user) {
      req.user = {
        id: user._id,
        userId: user._id,
        username: user.username,
        email: user.email,
        rating: user.rating,
        stats: user.stats,
        createdAt: user.createdAt,
        lastActive: user.lastActive
      };
      req.tokenPayload = decoded;
    } else {
      req.user = null;
    }

    next();

  } catch (error) {
    // If token verification fails, continue without user info
    req.user = null;
    next();
  }
};

/**
 * Socket.IO Authentication Middleware
 * Verifies JWT tokens for Socket.IO connections
 */
const authenticateSocket = async (socket, next) => {
  try {
    // Get token from handshake auth or query
    const token = socket.handshake.auth.token || socket.handshake.query.token;

    if (!token) {
      return next(new Error('Authentication error: No token provided'));
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get user from database
    const user = await User.findById(decoded.userId).select('-passwordHash');

    if (!user) {
      return next(new Error('Authentication error: User not found'));
    }

    // Add user information to socket
    socket.user = {
      id: user._id,
      userId: user._id,
      username: user.username,
      email: user.email,
      rating: user.rating,
      stats: user.stats
    };

    socket.tokenPayload = decoded;

    next();

  } catch (error) {
    console.error('Socket authentication error:', error);

    if (error.name === 'TokenExpiredError') {
      return next(new Error('Authentication error: Token expired'));
    }

    if (error.name === 'JsonWebTokenError') {
      return next(new Error('Authentication error: Invalid token'));
    }

    return next(new Error('Authentication error: Failed to authenticate'));
  }
};

module.exports = {
  authenticateToken,
  optionalAuth,
  authenticateSocket
};