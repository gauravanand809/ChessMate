const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const GameCompletionService = require('../GameCompletionService');
const User = require('../../models/User');
const Game = require('../../models/Game');

describe('GameCompletionService', () => {
  let mongoServer;
  let whiteUser, blackUser, testGame;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear the database
    await User.deleteMany({});
    await Game.deleteMany({});

    // Create test users with proper bcrypt hashes
    whiteUser = new User({
      username: 'whitePlayer',
      email: 'white@test.com',
      passwordHash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uIoW', // "password123"
      rating: 1200,
      stats: {
        gamesPlayed: 10,
        wins: 5,
        losses: 3,
        draws: 2
      }
    });
    await whiteUser.save();

    blackUser = new User({
      username: 'blackPlayer',
      email: 'black@test.com',
      passwordHash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uIoW', // "password456"
      rating: 1400,
      stats: {
        gamesPlayed: 20,
        wins: 12,
        losses: 6,
        draws: 2
      }
    });
    await blackUser.save();

    // Create test game
    testGame = new Game({
      players: {
        white: {
          userId: whiteUser._id,
          username: whiteUser.username,
          rating: whiteUser.rating,
          timeRemaining: 300000
        },
        black: {
          userId: blackUser._id,
          username: blackUser.username,
          rating: blackUser.rating,
          timeRemaining: 300000
        }
      },
      status: 'active',
      timeControl: 300000
    });
    await testGame.save();
  });

  describe('completeGame', () => {
    test('should complete game with white win and update ratings/stats', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGame({
        gameId: testGame._id,
        winner: 'white',
        endReason: 'checkmate',
        finalFen
      });

      // Check game completion
      expect(result.game.status).toBe('completed');
      expect(result.game.result.winner).toBe('white');
      expect(result.game.result.endReason).toBe('checkmate');
      expect(result.game.gameState.finalFen).toBe(finalFen);
      expect(result.game.endTime).toBeDefined();

      // Check rating changes
      expect(result.ratingChanges.white.oldRating).toBe(1200);
      expect(result.ratingChanges.white.newRating).toBeGreaterThan(1200);
      expect(result.ratingChanges.white.change).toBeGreaterThan(0);
      
      expect(result.ratingChanges.black.oldRating).toBe(1400);
      expect(result.ratingChanges.black.newRating).toBeLessThan(1400);
      expect(result.ratingChanges.black.change).toBeLessThan(0);

      // Verify users were updated in database
      const updatedWhiteUser = await User.findById(whiteUser._id);
      const updatedBlackUser = await User.findById(blackUser._id);

      expect(updatedWhiteUser.rating).toBe(result.ratingChanges.white.newRating);
      expect(updatedWhiteUser.stats.gamesPlayed).toBe(11);
      expect(updatedWhiteUser.stats.wins).toBe(6);

      expect(updatedBlackUser.rating).toBe(result.ratingChanges.black.newRating);
      expect(updatedBlackUser.stats.gamesPlayed).toBe(21);
      expect(updatedBlackUser.stats.losses).toBe(7);
    });

    test('should complete game with black win and update ratings/stats', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 2 3';
      
      const result = await GameCompletionService.completeGame({
        gameId: testGame._id,
        winner: 'black',
        endReason: 'checkmate',
        finalFen
      });

      expect(result.game.result.winner).toBe('black');
      expect(result.ratingChanges.black.newRating).toBeGreaterThan(1400);
      expect(result.ratingChanges.white.newRating).toBeLessThan(1200);

      // Verify user stats
      const updatedWhiteUser = await User.findById(whiteUser._id);
      const updatedBlackUser = await User.findById(blackUser._id);

      expect(updatedWhiteUser.stats.losses).toBe(4);
      expect(updatedBlackUser.stats.wins).toBe(13);
    });

    test('should complete game with draw and update ratings/stats', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGame({
        gameId: testGame._id,
        winner: 'draw',
        endReason: 'draw_agreement',
        finalFen
      });

      expect(result.game.result.winner).toBe('draw');
      
      // In a draw between unequal ratings, lower rated player should gain points
      expect(result.ratingChanges.white.newRating).toBeGreaterThan(1200);
      expect(result.ratingChanges.black.newRating).toBeLessThan(1400);

      // Verify user stats
      const updatedWhiteUser = await User.findById(whiteUser._id);
      const updatedBlackUser = await User.findById(blackUser._id);

      expect(updatedWhiteUser.stats.draws).toBe(3);
      expect(updatedBlackUser.stats.draws).toBe(3);
    });

    test('should throw error for non-existent game', async () => {
      const fakeGameId = new mongoose.Types.ObjectId();
      
      await expect(GameCompletionService.completeGame({
        gameId: fakeGameId,
        winner: 'white',
        endReason: 'checkmate',
        finalFen: 'some-fen'
      })).rejects.toThrow('Game not found');
    });

    test('should throw error for already completed game', async () => {
      // Complete the game first
      await testGame.endGame('white', 'checkmate', 'some-fen');
      
      await expect(GameCompletionService.completeGame({
        gameId: testGame._id,
        winner: 'white',
        endReason: 'checkmate',
        finalFen: 'some-fen'
      })).rejects.toThrow('Game is already completed');
    });
  });

  describe('convenience methods', () => {
    test('completeGameByTimeout should work correctly', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGameByTimeout(
        testGame._id, 
        'white', 
        finalFen
      );

      expect(result.game.result.winner).toBe('black');
      expect(result.game.result.endReason).toBe('timeout');
    });

    test('completeGameByResignation should work correctly', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGameByResignation(
        testGame._id, 
        'black', 
        finalFen
      );

      expect(result.game.result.winner).toBe('white');
      expect(result.game.result.endReason).toBe('resignation');
    });

    test('completeGameByCheckmate should work correctly', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGameByCheckmate(
        testGame._id, 
        'white', 
        finalFen
      );

      expect(result.game.result.winner).toBe('white');
      expect(result.game.result.endReason).toBe('checkmate');
    });

    test('completeGameByDrawAgreement should work correctly', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGameByDrawAgreement(
        testGame._id, 
        finalFen
      );

      expect(result.game.result.winner).toBe('draw');
      expect(result.game.result.endReason).toBe('draw_agreement');
    });

    test('completeGameByStalemate should work correctly', async () => {
      const finalFen = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
      
      const result = await GameCompletionService.completeGameByStalemate(
        testGame._id, 
        finalFen
      );

      expect(result.game.result.winner).toBe('draw');
      expect(result.game.result.endReason).toBe('stalemate');
    });
  });

  describe('getPlayerResult', () => {
    test('should return correct results for different scenarios', () => {
      expect(GameCompletionService.getPlayerResult('white', 'white')).toBe('win');
      expect(GameCompletionService.getPlayerResult('white', 'black')).toBe('loss');
      expect(GameCompletionService.getPlayerResult('black', 'white')).toBe('loss');
      expect(GameCompletionService.getPlayerResult('black', 'black')).toBe('win');
      expect(GameCompletionService.getPlayerResult('draw', 'white')).toBe('draw');
      expect(GameCompletionService.getPlayerResult('draw', 'black')).toBe('draw');
    });
  });

  describe('getGameCompletionStats', () => {
    beforeEach(async () => {
      // Create some completed games for testing
      const completedGame1 = new Game({
        players: {
          white: {
            userId: whiteUser._id,
            username: whiteUser.username,
            rating: 1200
          },
          black: {
            userId: blackUser._id,
            username: blackUser.username,
            rating: 1400
          }
        },
        status: 'completed',
        result: {
          winner: 'white',
          endReason: 'checkmate'
        },
        gameState: {
          finalFen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
        },
        endTime: new Date(),
        ratingChanges: {
          white: { change: 24 },
          black: { change: -24 }
        }
      });
      await completedGame1.save();

      const completedGame2 = new Game({
        players: {
          white: {
            userId: whiteUser._id,
            username: whiteUser.username,
            rating: 1224
          },
          black: {
            userId: blackUser._id,
            username: blackUser.username,
            rating: 1376
          }
        },
        status: 'completed',
        result: {
          winner: 'draw',
          endReason: 'draw_agreement'
        },
        gameState: {
          finalFen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
        },
        endTime: new Date(),
        ratingChanges: {
          white: { change: 8 },
          black: { change: -8 }
        }
      });
      await completedGame2.save();
    });

    test('should return overall game completion stats', async () => {
      const stats = await GameCompletionService.getGameCompletionStats();
      
      expect(stats.totalGames).toBe(2);
      expect(stats.endReasons).toHaveLength(2);
      expect(stats.breakdown.checkmate).toBeDefined();
      expect(stats.breakdown.draw_agreement).toBeDefined();
      expect(stats.breakdown.checkmate.count).toBe(1);
      expect(stats.breakdown.draw_agreement.count).toBe(1);
    });

    test('should return user-specific game completion stats', async () => {
      const stats = await GameCompletionService.getGameCompletionStats(whiteUser._id);
      
      expect(stats.totalGames).toBe(2);
      expect(stats.endReasons).toHaveLength(2);
    });
  });

  describe('validateGameCompletionData', () => {
    test('should validate correct game completion data', () => {
      const validData = {
        gameId: testGame._id,
        winner: 'white',
        endReason: 'checkmate',
        finalFen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
      };

      expect(() => GameCompletionService.validateGameCompletionData(validData)).not.toThrow();
    });

    test('should throw error for missing gameId', () => {
      const invalidData = {
        winner: 'white',
        endReason: 'checkmate',
        finalFen: 'some-fen'
      };

      expect(() => GameCompletionService.validateGameCompletionData(invalidData))
        .toThrow('Game ID is required');
    });

    test('should throw error for invalid winner', () => {
      const invalidData = {
        gameId: testGame._id,
        winner: 'invalid',
        endReason: 'checkmate',
        finalFen: 'some-fen'
      };

      expect(() => GameCompletionService.validateGameCompletionData(invalidData))
        .toThrow('Valid winner is required');
    });

    test('should throw error for invalid endReason', () => {
      const invalidData = {
        gameId: testGame._id,
        winner: 'white',
        endReason: 'invalid',
        finalFen: 'some-fen'
      };

      expect(() => GameCompletionService.validateGameCompletionData(invalidData))
        .toThrow('Valid end reason is required');
    });

    test('should throw error for missing finalFen', () => {
      const invalidData = {
        gameId: testGame._id,
        winner: 'white',
        endReason: 'checkmate'
      };

      expect(() => GameCompletionService.validateGameCompletionData(invalidData))
        .toThrow('Final FEN position is required');
    });
  });

  describe('transaction handling', () => {
    test('should handle database errors gracefully', async () => {
      // Test with an invalid game ID format to trigger an error
      const invalidGameId = 'invalid-game-id';
      
      await expect(GameCompletionService.completeGame({
        gameId: invalidGameId,
        winner: 'white',
        endReason: 'checkmate',
        finalFen: 'some-fen'
      })).rejects.toThrow();

      // Verify original game was not affected
      const unchangedGame = await Game.findById(testGame._id);
      expect(unchangedGame.status).toBe('active');
    });
  });
});