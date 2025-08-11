const User = require('../models/User');
const Game = require('../models/Game');
const RatingCalculator = require('./RatingCalculator');

/**
 * GameCompletionService - Handles game completion logic including:
 * - Rating calculations and updates
 * - User statistics updates
 * - Game record saving with rating changes
 */
class GameCompletionService {
  /**
   * Complete a game and update all related data
   * 
   * @param {Object} gameData - Game completion data
   * @param {string} gameData.gameId - MongoDB ObjectId of the game
   * @param {string} gameData.winner - 'white', 'black', or 'draw'
   * @param {string} gameData.endReason - Reason for game end
   * @param {string} gameData.finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGame(gameData) {
    const { gameId, winner, endReason, finalFen } = gameData;
    
    try {
      // Find the game and populate player data
      const game = await Game.findById(gameId)
        .populate('players.white.userId')
        .populate('players.black.userId');
      
      if (!game) {
        throw new Error('Game not found');
      }
      
      if (game.status === 'completed') {
        throw new Error('Game is already completed');
      }
      
      // Get current user data
      const whiteUser = game.players.white.userId;
      const blackUser = game.players.black.userId;
      
      if (!whiteUser || !blackUser) {
        throw new Error('Player data not found');
      }
      
      // Calculate new ratings using RatingCalculator
      const ratingResult = RatingCalculator.calculateNewRatings(
        {
          rating: whiteUser.rating,
          gamesPlayed: whiteUser.stats.gamesPlayed
        },
        {
          rating: blackUser.rating,
          gamesPlayed: blackUser.stats.gamesPlayed
        },
        winner
      );
      
      // Start a transaction to ensure data consistency
      const session = await Game.startSession();
      session.startTransaction();
      
      try {
        // Update user ratings
        await whiteUser.updateRating(ratingResult.white.newRating);
        await blackUser.updateRating(ratingResult.black.newRating);
        
        // Update user statistics
        const whiteResult = this.getPlayerResult(winner, 'white');
        const blackResult = this.getPlayerResult(winner, 'black');
        
        await whiteUser.updateStats(whiteResult);
        await blackUser.updateStats(blackResult);
        
        // Update game record with rating changes
        game.ratingChanges = {
          white: {
            oldRating: ratingResult.white.oldRating,
            newRating: ratingResult.white.newRating,
            change: ratingResult.white.ratingChange
          },
          black: {
            oldRating: ratingResult.black.oldRating,
            newRating: ratingResult.black.newRating,
            change: ratingResult.black.ratingChange
          }
        };
        
        // End the game
        await game.endGame(winner, endReason, finalFen);
        
        // Commit the transaction
        await session.commitTransaction();
        
        return {
          game: game,
          ratingChanges: game.ratingChanges,
          players: {
            white: {
              userId: whiteUser._id,
              username: whiteUser.username,
              oldRating: ratingResult.white.oldRating,
              newRating: ratingResult.white.newRating,
              ratingChange: ratingResult.white.ratingChange,
              stats: whiteUser.stats
            },
            black: {
              userId: blackUser._id,
              username: blackUser.username,
              oldRating: ratingResult.black.oldRating,
              newRating: ratingResult.black.newRating,
              ratingChange: ratingResult.black.ratingChange,
              stats: blackUser.stats
            }
          }
        };
        
      } catch (error) {
        // Rollback the transaction on error
        await session.abortTransaction();
        throw error;
      } finally {
        session.endSession();
      }
      
    } catch (error) {
      throw new Error(`Failed to complete game: ${error.message}`);
    }
  }
  
  /**
   * Complete a game by timeout
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} timedOutPlayer - 'white' or 'black'
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByTimeout(gameId, timedOutPlayer, finalFen) {
    const winner = timedOutPlayer === 'white' ? 'black' : 'white';
    
    return this.completeGame({
      gameId,
      winner,
      endReason: 'timeout',
      finalFen
    });
  }
  
  /**
   * Complete a game by resignation
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} resigningPlayer - 'white' or 'black'
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByResignation(gameId, resigningPlayer, finalFen) {
    const winner = resigningPlayer === 'white' ? 'black' : 'white';
    
    return this.completeGame({
      gameId,
      winner,
      endReason: 'resignation',
      finalFen
    });
  }
  
  /**
   * Complete a game by checkmate
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} winner - 'white' or 'black'
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByCheckmate(gameId, winner, finalFen) {
    return this.completeGame({
      gameId,
      winner,
      endReason: 'checkmate',
      finalFen
    });
  }
  
  /**
   * Complete a game by draw agreement
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByDrawAgreement(gameId, finalFen) {
    return this.completeGame({
      gameId,
      winner: 'draw',
      endReason: 'draw_agreement',
      finalFen
    });
  }
  
  /**
   * Complete a game by stalemate
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByStalemate(gameId, finalFen) {
    return this.completeGame({
      gameId,
      winner: 'draw',
      endReason: 'stalemate',
      finalFen
    });
  }
  
  /**
   * Complete a game by insufficient material
   * 
   * @param {string} gameId - MongoDB ObjectId of the game
   * @param {string} finalFen - Final board position
   * @returns {Object} Updated game with rating changes
   */
  static async completeGameByInsufficientMaterial(gameId, finalFen) {
    return this.completeGame({
      gameId,
      winner: 'draw',
      endReason: 'insufficient_material',
      finalFen
    });
  }
  
  /**
   * Get the result for a specific player based on game winner
   * 
   * @param {string} gameWinner - 'white', 'black', or 'draw'
   * @param {string} playerColor - 'white' or 'black'
   * @returns {string} 'win', 'loss', or 'draw'
   */
  static getPlayerResult(gameWinner, playerColor) {
    if (gameWinner === 'draw') {
      return 'draw';
    }
    
    return gameWinner === playerColor ? 'win' : 'loss';
  }
  
  /**
   * Get game completion statistics
   * 
   * @param {string} userId - User ID to get stats for (optional)
   * @returns {Object} Game completion statistics
   */
  static async getGameCompletionStats(userId = null) {
    try {
      let matchCondition = { status: 'completed' };
      
      if (userId) {
        matchCondition = {
          ...matchCondition,
          $or: [
            { 'players.white.userId': userId },
            { 'players.black.userId': userId }
          ]
        };
      }
      
      const stats = await Game.aggregate([
        { $match: matchCondition },
        {
          $group: {
            _id: '$result.endReason',
            count: { $sum: 1 },
            avgRatingChange: {
              $avg: {
                $add: [
                  { $abs: '$ratingChanges.white.change' },
                  { $abs: '$ratingChanges.black.change' }
                ]
              }
            }
          }
        },
        { $sort: { count: -1 } }
      ]);
      
      const totalGames = stats.reduce((sum, stat) => sum + stat.count, 0);
      
      return {
        totalGames,
        endReasons: stats,
        breakdown: stats.reduce((acc, stat) => {
          acc[stat._id] = {
            count: stat.count,
            percentage: Math.round((stat.count / totalGames) * 100),
            avgRatingChange: Math.round(stat.avgRatingChange || 0)
          };
          return acc;
        }, {})
      };
      
    } catch (error) {
      throw new Error(`Failed to get game completion stats: ${error.message}`);
    }
  }
  
  /**
   * Validate game completion data
   * 
   * @param {Object} gameData - Game completion data to validate
   * @returns {boolean} True if valid
   */
  static validateGameCompletionData(gameData) {
    const { gameId, winner, endReason, finalFen } = gameData;
    
    if (!gameId) {
      throw new Error('Game ID is required');
    }
    
    if (!winner || !['white', 'black', 'draw'].includes(winner)) {
      throw new Error('Valid winner is required (white, black, or draw)');
    }
    
    if (!endReason || ![
      'checkmate', 'timeout', 'resignation', 'draw_agreement',
      'stalemate', 'insufficient_material', 'threefold_repetition', 'fifty_move_rule'
    ].includes(endReason)) {
      throw new Error('Valid end reason is required');
    }
    
    if (!finalFen || typeof finalFen !== 'string') {
      throw new Error('Final FEN position is required');
    }
    
    return true;
  }
}

module.exports = GameCompletionService;