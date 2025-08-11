const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

/**
 * User Schema for chess game application
 * Includes authentication fields, rating system, and game statistics
 */
const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters long'],
    maxlength: [20, 'Username cannot exceed 20 characters'],
    match: [/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens']
  },
  
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    trim: true,
    lowercase: true,
    match: [
      /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
      'Please provide a valid email address'
    ]
  },
  
  passwordHash: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [60, 'Password hash is invalid'] // bcrypt hash length
  },
  
  rating: {
    type: Number,
    default: 1200,
    min: [100, 'Rating cannot be below 100'],
    max: [3000, 'Rating cannot exceed 3000']
  },
  
  stats: {
    gamesPlayed: {
      type: Number,
      default: 0,
      min: [0, 'Games played cannot be negative']
    },
    wins: {
      type: Number,
      default: 0,
      min: [0, 'Wins cannot be negative']
    },
    losses: {
      type: Number,
      default: 0,
      min: [0, 'Losses cannot be negative']
    },
    draws: {
      type: Number,
      default: 0,
      min: [0, 'Draws cannot be negative']
    }
  },
  
  createdAt: {
    type: Date,
    default: Date.now
  },
  
  lastActive: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true, // Adds createdAt and updatedAt automatically
  toJSON: {
    transform: function(doc, ret) {
      // Remove sensitive information when converting to JSON
      delete ret.passwordHash;
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for performance and uniqueness
userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ rating: -1 }); // For leaderboard queries
userSchema.index({ lastActive: -1 }); // For active user queries

// Virtual for win rate calculation
userSchema.virtual('winRate').get(function() {
  if (this.stats.gamesPlayed === 0) return 0;
  return Math.round((this.stats.wins / this.stats.gamesPlayed) * 100);
});

// Virtual for total games validation
userSchema.virtual('totalGamesCheck').get(function() {
  return this.stats.wins + this.stats.losses + this.stats.draws === this.stats.gamesPlayed;
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('passwordHash')) return next();
  
  try {
    // Hash password with cost of 12 (recommended for security)
    const saltRounds = 12;
    this.passwordHash = await bcrypt.hash(this.passwordHash, saltRounds);
    next();
  } catch (error) {
    next(error);
  }
});

// Pre-save middleware to update lastActive
userSchema.pre('save', function(next) {
  if (this.isNew || this.isModified()) {
    this.lastActive = new Date();
  }
  next();
});

// Instance method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.passwordHash);
  } catch (error) {
    throw new Error('Password comparison failed');
  }
};

// Instance method to update game statistics
userSchema.methods.updateStats = function(result) {
  this.stats.gamesPlayed += 1;
  
  switch (result) {
    case 'win':
      this.stats.wins += 1;
      break;
    case 'loss':
      this.stats.losses += 1;
      break;
    case 'draw':
      this.stats.draws += 1;
      break;
    default:
      throw new Error('Invalid game result');
  }
  
  this.lastActive = new Date();
  return this.save();
};

// Instance method to update rating
userSchema.methods.updateRating = function(newRating) {
  // Ensure rating stays within bounds
  this.rating = Math.max(100, Math.min(3000, Math.round(newRating)));
  this.lastActive = new Date();
  return this.save();
};

// Static method to find users by rating range
userSchema.statics.findByRatingRange = function(minRating, maxRating) {
  return this.find({
    rating: { $gte: minRating, $lte: maxRating }
  }).sort({ rating: -1 });
};

// Static method to get leaderboard
userSchema.statics.getLeaderboard = function(limit = 10) {
  return this.find({
    'stats.gamesPlayed': { $gte: 5 } // Only include users with at least 5 games
  })
  .sort({ rating: -1 })
  .limit(limit)
  .select('username rating stats createdAt');
};

// Static method to search users by username
userSchema.statics.searchByUsername = function(searchTerm, limit = 10) {
  return this.find({
    username: { $regex: searchTerm, $options: 'i' }
  })
  .limit(limit)
  .select('username rating stats.gamesPlayed');
};

// Validation for stats consistency
userSchema.pre('validate', function(next) {
  const totalGames = this.stats.wins + this.stats.losses + this.stats.draws;
  if (totalGames !== this.stats.gamesPlayed) {
    next(new Error('Game statistics are inconsistent'));
  } else {
    next();
  }
});

const User = mongoose.model('User', userSchema);

module.exports = User;