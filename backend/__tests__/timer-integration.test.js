const { Chess } = require('chess.js');
const GameTimer = require('../utils/GameTimer');

// Mock Socket.IO
const mockIo = {
  emit: jest.fn()
};

describe('Timer Integration with Chess Game', () => {
  let game;
  let timer;
  const whitePlayerId = 'white-player-1';
  const blackPlayerId = 'black-player-1';
  const gameId = 'test-game-1';

  beforeEach(() => {
    jest.clearAllMocks();
    game = new Chess();
    timer = GameTimer.createTimer('5min', whitePlayerId, blackPlayerId, mockIo, gameId);
  });

  afterEach(() => {
    if (timer) {
      timer.stopAllTimers();
    }
  });

  test('should start timer for white player when game begins', () => {
    // Start timer for white (first player)
    timer.startTimer('white');
    
    expect(timer.activePlayer).toBe('white');
    expect(timer.getTimeRemaining('white')).toBe(300000); // 5 minutes
    expect(timer.getTimeRemaining('black')).toBe(300000); // 5 minutes
  });

  test('should switch timer after each move', () => {
    // Start timer for white
    timer.startTimer('white');
    expect(timer.activePlayer).toBe('white');
    
    // Make a move (white's turn)
    const move = game.move('e4');
    expect(move).toBeTruthy();
    expect(game.turn()).toBe('b'); // Now it's black's turn
    
    // Switch timer to black
    timer.switchTimer();
    expect(timer.activePlayer).toBe('black');
    
    // Make another move (black's turn)
    const blackMove = game.move('e5');
    expect(blackMove).toBeTruthy();
    expect(game.turn()).toBe('w'); // Now it's white's turn again
    
    // Switch timer back to white
    timer.switchTimer();
    expect(timer.activePlayer).toBe('white');
  });

  test('should stop timer when game ends by checkmate', () => {
    // Set up a quick checkmate scenario (Fool's Mate)
    game.move('f3');
    game.move('e5');
    game.move('g4');
    game.move('Qh4'); // Checkmate
    
    expect(game.isGameOver()).toBe(true);
    expect(game.isCheckmate()).toBe(true);
    
    // Timer should be stopped when game ends
    timer.stopAllTimers();
    expect(timer.gameEnded).toBe(true);
    expect(timer.activePlayer).toBeNull();
  });

  test('should handle timeout scenario', (done) => {
    // Create a timer with very short time for testing
    const shortTimer = new GameTimer(1000, whitePlayerId, blackPlayerId, mockIo, gameId); // 1 second
    
    // Start timer for white
    shortTimer.startTimer('white');
    
    // Wait for timeout
    setTimeout(() => {
      expect(shortTimer.isTimeExpired('white')).toBe(true);
      expect(shortTimer.gameEnded).toBe(true);
      expect(mockIo.emit).toHaveBeenCalledWith("gameOver", expect.objectContaining({
        result: 'black',
        reason: 'timeout',
        expiredPlayer: 'white'
      }));
      
      shortTimer.stopAllTimers();
      done();
    }, 1100);
  });

  test('should pause timer when game is paused', () => {
    timer.startTimer('white');
    expect(timer.activePlayer).toBe('white');
    
    // Pause timer (e.g., when player disconnects)
    timer.pauseTimer();
    expect(timer.activePlayer).toBeNull();
    expect(timer.timerInterval).toBeNull();
  });

  test('should broadcast timer updates', () => {
    timer.startTimer('white');
    
    // Manually trigger timer update
    timer.broadcastTimerUpdate();
    
    expect(mockIo.emit).toHaveBeenCalledWith("timerUpdate", expect.objectContaining({
      timers: {
        white: expect.any(Number),
        black: expect.any(Number)
      },
      activePlayer: 'white',
      gameId: gameId
    }));
  });

  test('should handle different time controls', () => {
    const timer5min = GameTimer.createTimer('5min', whitePlayerId, blackPlayerId, mockIo, gameId);
    const timer10min = GameTimer.createTimer('10min', whitePlayerId, blackPlayerId, mockIo, gameId);
    
    expect(timer5min.timeControl).toBe(300000); // 5 minutes
    expect(timer10min.timeControl).toBe(600000); // 10 minutes
    
    timer5min.stopAllTimers();
    timer10min.stopAllTimers();
  });
});