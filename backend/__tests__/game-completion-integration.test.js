const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const GameCompletionService = require('../utils/GameCompletionService');
const User = require('../models/User');
const Game = require('../models/Game');

describe('Game Completion Integration', () => {
  let mongoServer;
  let whiteUser, blackUser;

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

    // Create test users
    whiteUser = new User({
      username: 'whitePlayer',
      email: 'white@test.com',
      passwordHash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uIoW',
      rating: 1200,
      stats: {
        gamesPlayed: 5,
        wins: 2,
        losses: 2,
        draws: 1
      }
    });
    await whiteUser.save();

    blackUser = new User({
      username: 'blackPlayer',
      email: 'black@test.com',
      passwordHash: '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uIoW',
      rating: 1400,
      stats: {
        gamesPlayed: 10,
        wins: 6,
        losses: 3,
        draws: 1
      }
    });
    await blackUser.save();
  });

  test('should complete full game lifecycle with rating and stats updates', async () => {
    // Create a new game
    const game = new Game({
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
      timeControl: 300000,
      gameState: {
        initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pgn: '',
        currentTurn: 'w'
      }
    });
    await game.save();

    // Complete the game with white winning by checkmate
    const result = await GameCompletionService.completeGame({
      gameId: game._id,
      winner: 'white',
      endReason: 'checkmate',
      finalFen: 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
    });

    // Verify game completion result
    expect(result.game.status).toBe('completed');
    expect(result.game.result.winner).toBe('white');
    expect(result.game.result.endReason).toBe('checkmate');
    expect(result.game.endTime).toBeDefined();

    // Verify rating changes
    expect(result.ratingChanges.white.oldRating).toBe(1200);
    expect(result.ratingChanges.white.newRating).toBeGreaterThan(1200);
    expect(result.ratingChanges.white.change).toBeGreaterThan(0);
    
    expect(result.ratingChanges.black.oldRating).toBe(1400);
    expect(result.ratingChanges.black.newRating).toBeLessThan(1400);
    expect(result.ratingChanges.black.change).toBeLessThan(0);

    // Verify users were updated in database
    const updatedWhiteUser = await User.findById(whiteUser._id);
    const updatedBlackUser = await User.findById(blackUser._id);

    // Check white player updates
    expect(updatedWhiteUser.rating).toBe(result.ratingChanges.white.newRating);
    expect(updatedWhiteUser.stats.gamesPlayed).toBe(6); // 5 + 1
    expect(updatedWhiteUser.stats.wins).toBe(3); // 2 + 1
    expect(updatedWhiteUser.stats.losses).toBe(2); // unchanged
    expect(updatedWhiteUser.stats.draws).toBe(1); // unchanged

    // Check black player updates
    expect(updatedBlackUser.rating).toBe(result.ratingChanges.black.newRating);
    expect(updatedBlackUser.stats.gamesPlayed).toBe(11); // 10 + 1
    expect(updatedBlackUser.stats.wins).toBe(6); // unchanged
    expect(updatedBlackUser.stats.losses).toBe(4); // 3 + 1
    expect(updatedBlackUser.stats.draws).toBe(1); // unchanged

    // Verify game record was updated
    const updatedGame = await Game.findById(game._id);
    expect(updatedGame.status).toBe('completed');
    expect(updatedGame.result.winner).toBe('white');
    expect(updatedGame.result.endReason).toBe('checkmate');
    expect(updatedGame.ratingChanges.white.change).toBe(result.ratingChanges.white.change);
    expect(updatedGame.ratingChanges.black.change).toBe(result.ratingChanges.black.change);
  });

  test('should handle draw game completion correctly', async () => {
    // Create a new game
    const game = new Game({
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
    await game.save();

    // Complete the game as a draw
    const result = await GameCompletionService.completeGame({
      gameId: game._id,
      winner: 'draw',
      endReason: 'stalemate',
      finalFen: 'k7/8/1K6/8/8/8/8/8 b - - 0 1'
    });

    // Verify game completion
    expect(result.game.result.winner).toBe('draw');
    expect(result.game.result.endReason).toBe('stalemate');

    // Verify users were updated
    const updatedWhiteUser = await User.findById(whiteUser._id);
    const updatedBlackUser = await User.findById(blackUser._id);

    // Both players should have their games played incremented and draws incremented
    expect(updatedWhiteUser.stats.gamesPlayed).toBe(6);
    expect(updatedWhiteUser.stats.draws).toBe(2);
    expect(updatedWhiteUser.stats.wins).toBe(2); // unchanged
    expect(updatedWhiteUser.stats.losses).toBe(2); // unchanged

    expect(updatedBlackUser.stats.gamesPlayed).toBe(11);
    expect(updatedBlackUser.stats.draws).toBe(2);
    expect(updatedBlackUser.stats.wins).toBe(6); // unchanged
    expect(updatedBlackUser.stats.losses).toBe(3); // unchanged
  });

  test('should handle timeout game completion correctly', async () => {
    // Create a new game
    const game = new Game({
      players: {
        white: {
          userId: whiteUser._id,
          username: whiteUser.username,
          rating: whiteUser.rating,
          timeRemaining: 0 // White has no time left
        },
        black: {
          userId: blackUser._id,
          username: blackUser.username,
          rating: blackUser.rating,
          timeRemaining: 150000
        }
      },
      status: 'active',
      timeControl: 300000
    });
    await game.save();

    // Complete the game by timeout (white timed out, black wins)
    const result = await GameCompletionService.completeGameByTimeout(
      game._id,
      'white', // player who timed out
      'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
    );

    // Verify game completion
    expect(result.game.result.winner).toBe('black');
    expect(result.game.result.endReason).toBe('timeout');

    // Verify users were updated
    const updatedWhiteUser = await User.findById(whiteUser._id);
    const updatedBlackUser = await User.findById(blackUser._id);

    // White should have a loss, black should have a win
    expect(updatedWhiteUser.stats.losses).toBe(3); // 2 + 1
    expect(updatedBlackUser.stats.wins).toBe(7); // 6 + 1
  });

  test('should handle resignation game completion correctly', async () => {
    // Create a new game
    const game = new Game({
      players: {
        white: {
          userId: whiteUser._id,
          username: whiteUser.username,
          rating: whiteUser.rating,
          timeRemaining: 250000
        },
        black: {
          userId: blackUser._id,
          username: blackUser.username,
          rating: blackUser.rating,
          timeRemaining: 280000
        }
      },
      status: 'active',
      timeControl: 300000
    });
    await game.save();

    // Complete the game by resignation (black resigns, white wins)
    const result = await GameCompletionService.completeGameByResignation(
      game._id,
      'black', // player who resigned
      'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 2 3'
    );

    // Verify game completion
    expect(result.game.result.winner).toBe('white');
    expect(result.game.result.endReason).toBe('resignation');

    // Verify users were updated
    const updatedWhiteUser = await User.findById(whiteUser._id);
    const updatedBlackUser = await User.findById(blackUser._id);

    // White should have a win, black should have a loss
    expect(updatedWhiteUser.stats.wins).toBe(3); // 2 + 1
    expect(updatedBlackUser.stats.losses).toBe(4); // 3 + 1
  });
});