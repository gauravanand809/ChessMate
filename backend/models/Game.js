const mongoose = require('mongoose');

/**
 * Game Schema for storing chess game history and state
 * Includes player information, game state, timers, and results
 */
const gameSchema = new mongoose.Schema({
  players: {
    white: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'White player user ID is required']
      },
      username: {
        type: String,
        required: [true, 'White player username is required']
      },
      rating: {
        type: Number,
        required: [true, 'White player rating is required'],
        min: [100, 'Rating cannot be below 100'],
        max: [3000, 'Rating cannot exceed 3000']
      },
      timeRemaining: {
        type: Number,
        default: 300000, // 5 minutes in milliseconds
        min: [0, 'Time remaining cannot be negative']
      }
    },
    black: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Black player user ID is required']
      },
      username: {
        type: String,
        required: [true, 'Black player username is required']
      },
      rating: {
        type: Number,
        required: [true, 'Black player rating is required'],
        min: [100, 'Rating cannot be below 100'],
        max: [3000, 'Rating cannot exceed 3000']
      },
      timeRemaining: {
        type: Number,
        default: 300000, // 5 minutes in milliseconds
        min: [0, 'Time remaining cannot be negative']
      }
    }
  },

  gameState: {
    initialFen: {
      type: String,
      default: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    },
    finalFen: {
      type: String,
      required: function() {
        return this.status === 'completed';
      }
    },
    pgn: {
      type: String,
      default: ''
    },
    moveHistory: [{
      moveNumber: Number,
      white: String,
      black: String,
      timestamp: {
        type: Date,
        default: Date.now
      }
    }],
    currentTurn: {
      type: String,
      enum: ['w', 'b'],
      default: 'w'
    }
  },

  status: {
    type: String,
    enum: ['waiting', 'active', 'completed', 'abandoned'],
    default: 'waiting'
  },

  result: {
    winner: {
      type: String,
      enum: ['white', 'black', 'draw', null],
      default: null
    },
    endReason: {
      type: String,
      enum: [
        'checkmate',
        'timeout',
        'resignation',
        'draw_agreement',
        'stalemate',
        'insufficient_material',
        'threefold_repetition',
        'fifty_move_rule',
        'abandoned'
      ],
      required: function() {
        return this.status === 'completed';
      }
    }
  },

  timeControl: {
    type: Number,
    required: [true, 'Time control is required'],
    enum: [300000, 600000], // 5 minutes or 10 minutes in milliseconds
    default: 300000
  },

  timers: {
    whiteTimeUsed: {
      type: Number,
      default: 0,
      min: [0, 'Time used cannot be negative']
    },
    blackTimeUsed: {
      type: Number,
      default: 0,
      min: [0, 'Time used cannot be negative']
    },
    lastMoveTime: {
      type: Date,
      default: Date.now
    },
    activePlayer: {
      type: String,
      enum: ['white', 'black', null],
      default: 'white'
    }
  },

  gameControls: {
    drawOffered: {
      by: {
        type: String,
        enum: ['white', 'black', null],
        default: null
      },
      pending: {
        type: Boolean,
        default: false
      },
      offeredAt: Date
    },
    resignationRequested: {
      type: Boolean,
      default: false
    }
  },

  ratingChanges: {
    white: {
      oldRating: Number,
      newRating: Number,
      change: Number
    },
    black: {
      oldRating: Number,
      newRating: Number,
      change: Number
    }
  },

  startTime: {
    type: Date,
    default: Date.now
  },

  endTime: {
    type: Date,
    required: function() {
      return this.status === 'completed';
    }
  },

  metadata: {
    serverVersion: String,
    clientVersions: {
      white: String,
      black: String
    },
    connectionInfo: {
      whiteIp: String,
      blackIp: String
    }
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc, ret) {
      delete ret.__v;
      return ret;
    }
  }
});

// Indexes for efficient queries
gameSchema.index({ 'players.white.userId': 1 });
gameSchema.index({ 'players.black.userId': 1 });
gameSchema.index({ status: 1 });
gameSchema.index({ startTime: -1 });
gameSchema.index({ endTime: -1 });
gameSchema.index({ 'result.winner': 1 });
gameSchema.index({ 'result.endReason': 1 });

// Compound indexes for common queries
gameSchema.index({ 
  $or: [
    { 'players.white.userId': 1 },
    { 'players.black.userId': 1 }
  ],
  status: 1,
  startTime: -1
});

// Virtual for game duration
gameSchema.virtual('duration').get(function() {
  if (this.endTime && this.startTime) {
    return this.endTime - this.startTime;
  }
  return null;
});

// Virtual for total moves
gameSchema.virtual('totalMoves').get(function() {
  return this.gameState.moveHistory.length;
});

// Virtual to check if user is participant
gameSchema.virtual('isParticipant').get(function() {
  return function(userId) {
    return this.players.white.userId.equals(userId) || 
           this.players.black.userId.equals(userId);
  }.bind(this);
});

// Instance method to add a move
gameSchema.methods.addMove = function(moveData) {
  const moveNumber = Math.ceil((this.gameState.moveHistory.length + 1) / 2);
  const isWhiteMove = this.gameState.currentTurn === 'w';
  
  let moveEntry = this.gameState.moveHistory.find(m => m.moveNumber === moveNumber);
  
  if (!moveEntry) {
    moveEntry = { moveNumber, white: null, black: null, timestamp: new Date() };
    this.gameState.moveHistory.push(moveEntry);
  }
  
  if (isWhiteMove) {
    moveEntry.white = moveData.san;
  } else {
    moveEntry.black = moveData.san;
  }
  
  // Update current turn
  this.gameState.currentTurn = this.gameState.currentTurn === 'w' ? 'b' : 'w';
  
  // Update timer information
  this.timers.lastMoveTime = new Date();
  this.timers.activePlayer = this.gameState.currentTurn === 'w' ? 'white' : 'black';
  
  return this.save();
};

// Instance method to end the game
gameSchema.methods.endGame = function(winner, endReason, finalFen) {
  this.status = 'completed';
  this.result.winner = winner;
  this.result.endReason = endReason;
  this.gameState.finalFen = finalFen;
  this.endTime = new Date();
  this.timers.activePlayer = null;
  
  return this.save();
};

// Instance method to offer draw
gameSchema.methods.offerDraw = function(playerColor) {
  this.gameControls.drawOffered.by = playerColor;
  this.gameControls.drawOffered.pending = true;
  this.gameControls.drawOffered.offeredAt = new Date();
  
  return this.save();
};

// Instance method to respond to draw offer
gameSchema.methods.respondToDrawOffer = function(accepted) {
  if (accepted) {
    return this.endGame('draw', 'draw_agreement', this.gameState.finalFen);
  } else {
    this.gameControls.drawOffered.by = null;
    this.gameControls.drawOffered.pending = false;
    this.gameControls.drawOffered.offeredAt = null;
    return this.save();
  }
};

// Instance method to update time remaining
gameSchema.methods.updateTimeRemaining = function(playerColor, timeRemaining) {
  if (playerColor === 'white') {
    this.players.white.timeRemaining = timeRemaining;
  } else if (playerColor === 'black') {
    this.players.black.timeRemaining = timeRemaining;
  }
  
  return this.save();
};

// Static method to find games by user
gameSchema.statics.findByUser = function(userId, limit = 10) {
  return this.find({
    $or: [
      { 'players.white.userId': userId },
      { 'players.black.userId': userId }
    ]
  })
  .sort({ startTime: -1 })
  .limit(limit)
  .populate('players.white.userId players.black.userId', 'username rating');
};

// Static method to find active games
gameSchema.statics.findActiveGames = function() {
  return this.find({ status: 'active' })
    .populate('players.white.userId players.black.userId', 'username rating');
};

// Static method to get game statistics
gameSchema.statics.getGameStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: '$result.endReason',
        count: { $sum: 1 }
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);
};

// Pre-save middleware to validate game state
gameSchema.pre('save', function(next) {
  // Ensure rating changes are consistent
  if (this.ratingChanges.white && this.ratingChanges.black) {
    const whiteChange = this.ratingChanges.white.newRating - this.ratingChanges.white.oldRating;
    const blackChange = this.ratingChanges.black.newRating - this.ratingChanges.black.oldRating;
    
    this.ratingChanges.white.change = whiteChange;
    this.ratingChanges.black.change = blackChange;
  }
  
  next();
});

const Game = mongoose.model('Game', gameSchema);

module.exports = Game;