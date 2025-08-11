/**
 * Centralized Error Handling Middleware
 * Provides consistent error responses and logging across the application
 */

/**
 * Global error handling middleware
 * Should be used as the last middleware in the Express app
 */
const globalErrorHandler = (err, req, res, next) => {
  console.error('Global error handler caught:', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    timestamp: new Date().toISOString()
  });

  // Handle specific error types
  if (err.name === 'ValidationError') {
    const validationErrors = Object.values(err.errors).map(error => error.message);
    return res.status(400).json({
      error: 'Validation failed',
      message: validationErrors.join(', '),
      details: validationErrors
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      error: 'Invalid ID format',
      message: 'The provided ID format is invalid'
    });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern)[0];
    return res.status(409).json({
      error: 'Duplicate field',
      message: `A record with this ${field} already exists`
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Token expired',
      message: 'Your session has expired. Please log in again.'
    });
  }

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: 'Invalid token',
      message: 'The provided token is invalid. Please log in again.'
    });
  }

  // Default server error
  res.status(err.status || 500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'production' 
      ? 'Something went wrong. Please try again later.'
      : err.message
  });
};

/**
 * 404 Not Found handler
 * Should be used before the global error handler
 */
const notFoundHandler = (req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  
  res.status(404).json({
    error: 'Route not found',
    message: `The requested endpoint ${req.method} ${req.originalUrl} does not exist`
  });
};

/**
 * Async error wrapper
 * Wraps async route handlers to catch errors and pass them to error middleware
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Rate limiting error handler
 */
const rateLimitHandler = (req, res) => {
  res.status(429).json({
    error: 'Too many requests',
    message: 'Too many requests from this IP. Please try again later.',
    retryAfter: req.rateLimit?.resetTime || '15 minutes'
  });
};

/**
 * Database connection error handler
 */
const handleDatabaseError = (error) => {
  console.error('Database error:', {
    error: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString()
  });

  // Return appropriate error response based on error type
  if (error.name === 'MongoNetworkError') {
    return {
      status: 503,
      error: 'Database connection error',
      message: 'Unable to connect to database. Please try again later.'
    };
  }

  if (error.name === 'MongoTimeoutError') {
    return {
      status: 504,
      error: 'Database timeout',
      message: 'Database operation timed out. Please try again.'
    };
  }

  return {
    status: 500,
    error: 'Database error',
    message: 'A database error occurred. Please try again later.'
  };
};

/**
 * Socket.IO error handler
 */
const handleSocketError = (socket, error, eventName = 'error') => {
  console.error('Socket error:', {
    socketId: socket.id,
    userId: socket.user?.id,
    username: socket.user?.username,
    error: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString()
  });

  // Send error to client
  socket.emit(eventName, {
    error: 'Socket error',
    message: process.env.NODE_ENV === 'production' 
      ? 'An error occurred. Please try again.'
      : error.message,
    timestamp: new Date().toISOString()
  });
};

/**
 * Input validation helper
 */
const validateInput = (data, rules) => {
  const errors = [];

  for (const [field, rule] of Object.entries(rules)) {
    const value = data[field];

    if (rule.required && (!value || (typeof value === 'string' && !value.trim()))) {
      errors.push(`${field} is required`);
      continue;
    }

    if (value && rule.type && typeof value !== rule.type) {
      errors.push(`${field} must be of type ${rule.type}`);
    }

    if (value && rule.minLength && value.length < rule.minLength) {
      errors.push(`${field} must be at least ${rule.minLength} characters long`);
    }

    if (value && rule.maxLength && value.length > rule.maxLength) {
      errors.push(`${field} must be no more than ${rule.maxLength} characters long`);
    }

    if (value && rule.pattern && !rule.pattern.test(value)) {
      errors.push(`${field} format is invalid`);
    }

    if (value && rule.min && value < rule.min) {
      errors.push(`${field} must be at least ${rule.min}`);
    }

    if (value && rule.max && value > rule.max) {
      errors.push(`${field} must be no more than ${rule.max}`);
    }
  }

  return errors;
};

module.exports = {
  globalErrorHandler,
  notFoundHandler,
  asyncHandler,
  rateLimitHandler,
  handleDatabaseError,
  handleSocketError,
  validateInput
};