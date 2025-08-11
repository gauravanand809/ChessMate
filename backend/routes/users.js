const express = require('express');
const User = require('../models/User');
const Game = require('../models/Game');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/users/:id
 * Get public user profile by user ID
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Find user by ID
    const user = await User.findById(id).select('-passwordHash -email');

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'The requested user does not exist'
      });
    }

    // Return public user information
    res.status(200).json({
      message: 'User profile retrieved successfully',
      user: {
        id: user._id,
        username: user.username,
        rating: user.rating,
        stats: user.stats,
        createdAt: user.createdAt,
        lastActive: user.lastActive
      }
    });

  } catch (error) {
    console.error('User profile retrieval error:', error);
    
    // Handle invalid ObjectId format
    if (error.name === 'CastError') {
      return res.status(400).json({
        error: 'Invalid user ID',
        message: 'The provided user ID format is invalid'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve user profile. Please try again later.'
    });
  }
});

/**
 * PUT /api/users/profile
 * Update current user's profile (requires authentication)
 */
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { email } = req.body;
    const userId = req.user.id;

    // Find the current user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User account not found'
      });
    }

    // Update allowed fields
    if (email && email !== user.email) {
      // Check if email is already taken
      const existingUser = await User.findOne({ 
        email: email.trim().toLowerCase(),
        _id: { $ne: userId }
      });

      if (existingUser) {
        return res.status(409).json({
          error: 'Email already taken',
          message: 'A user with this email already exists'
        });
      }

      user.email = email.trim().toLowerCase();
    }

    // Save updated user
    const updatedUser = await user.save();

    res.status(200).json({
      message: 'Profile updated successfully',
      user: {
        id: updatedUser._id,
        username: updatedUser.username,
        email: updatedUser.email,
        rating: updatedUser.rating,
        stats: updatedUser.stats,
        lastActive: updatedUser.lastActive
      }
    });

  } catch (error) {
    console.error('Profile update error:', error);

    // Handle validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        error: 'Validation failed',
        message: validationErrors.join(', ')
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update profile. Please try again later.'
    });
  }
});

/**
 * GET /api/users/:id/games
 * Get user's game history
 */
router.get('/:id/games', async (req, res) => {
  try {
    const { id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Verify user exists
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'The requested user does not exist'
      });
    }

    // Find games where user participated
    const games = await Game.find({
      $or: [
        { 'players.white.userId': id },
        { 'players.black.userId': id }
      ]
    })
    .sort({ endTime: -1 })
    .skip(skip)
    .limit(limit)
    .populate('players.white.userId', 'username rating')
    .populate('players.black.userId', 'username rating');

    // Get total count for pagination
    const totalGames = await Game.countDocuments({
      $or: [
        { 'players.white.userId': id },
        { 'players.black.userId': id }
      ]
    });

    res.status(200).json({
      message: 'Game history retrieved successfully',
      games: games,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalGames / limit),
        totalGames: totalGames,
        hasNextPage: page < Math.ceil(totalGames / limit),
        hasPrevPage: page > 1
      }
    });

  } catch (error) {
    console.error('Game history retrieval error:', error);
    
    // Handle invalid ObjectId format
    if (error.name === 'CastError') {
      return res.status(400).json({
        error: 'Invalid user ID',
        message: 'The provided user ID format is invalid'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve game history. Please try again later.'
    });
  }
});

/**
 * GET /api/users/:id/rating-history
 * Get user's rating history from completed games
 */
router.get('/:id/rating-history', async (req, res) => {
  try {
    const { id } = req.params;
    const limit = parseInt(req.query.limit) || 50;

    // Verify user exists
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'The requested user does not exist'
      });
    }

    // Find games where user participated, sorted by end time
    const games = await Game.find({
      $or: [
        { 'players.white.userId': id },
        { 'players.black.userId': id }
      ],
      endTime: { $exists: true }
    })
    .sort({ endTime: 1 })
    .limit(limit)
    .select('endTime players ratingChanges result');

    // Build rating history array
    let currentRating = 1200; // Starting rating
    const ratingHistory = [{ date: user.createdAt, rating: currentRating }];

    games.forEach(game => {
      const isWhite = game.players.white.userId.toString() === id;
      const ratingChange = isWhite ? game.ratingChanges.white : game.ratingChanges.black;
      
      if (ratingChange !== undefined) {
        currentRating += ratingChange;
        ratingHistory.push({
          date: game.endTime,
          rating: currentRating,
          change: ratingChange,
          gameId: game._id
        });
      }
    });

    res.status(200).json({
      message: 'Rating history retrieved successfully',
      ratingHistory: ratingHistory,
      currentRating: user.rating
    });

  } catch (error) {
    console.error('Rating history retrieval error:', error);
    
    // Handle invalid ObjectId format
    if (error.name === 'CastError') {
      return res.status(400).json({
        error: 'Invalid user ID',
        message: 'The provided user ID format is invalid'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve rating history. Please try again later.'
    });
  }
});

/**
 * GET /api/users/leaderboard
 * Get top-rated players leaderboard
 */
router.get('/leaderboard', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    // Get top-rated users with at least 1 game played
    const users = await User.find({
      'stats.gamesPlayed': { $gt: 0 }
    })
    .select('-passwordHash -email')
    .sort({ rating: -1 })
    .skip(skip)
    .limit(limit);

    // Get total count for pagination
    const totalUsers = await User.countDocuments({
      'stats.gamesPlayed': { $gt: 0 }
    });

    // Add rank to each user
    const rankedUsers = users.map((user, index) => ({
      ...user.toObject(),
      rank: skip + index + 1
    }));

    res.status(200).json({
      message: 'Leaderboard retrieved successfully',
      users: rankedUsers,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalUsers / limit),
        totalUsers: totalUsers,
        hasNextPage: page < Math.ceil(totalUsers / limit),
        hasPrevPage: page > 1
      }
    });

  } catch (error) {
    console.error('Leaderboard retrieval error:', error);

    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to retrieve leaderboard. Please try again later.'
    });
  }
});

module.exports = router;