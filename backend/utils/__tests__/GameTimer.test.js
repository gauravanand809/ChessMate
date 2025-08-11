const GameTimer = require('../GameTimer');

// Mock Socket.IO
const mockIo = {
  emit: jest.fn()
};

describe('GameTimer', () => {
  let timer;
  const whitePlayerId = 'white-player-1';
  const blackPlayerId = 'black-player-1';
  const gameId = 'test-game-1';

  beforeEach(() => {
    jest.clearAllMocks();
    timer = new GameTimer(300000, whitePlayerId, blackPlayerId, mockIo, gameId); // 5 minutes
  });

  afterEach(() => {
    if (timer) {
      timer.stopAllTimers();
    }
  });

  test('should initialize with correct time control', () => {
    expect(timer.timeControl).toBe(300000);
    expect(timer.getTimeRemaining('white')).toBe(300000);
    expect(timer.getTimeRemaining('black')).toBe(300000);
    expect(timer.activePlayer).toBeNull();
  });

  test('should start timer for white player', () => {
    timer.startTimer('white');
    expect(timer.activePlayer).toBe('white');
    expect(timer.timerInterval).not.toBeNull();
  });

  test('should switch timer between players', () => {
    timer.startTimer('white');
    expect(timer.activePlayer).toBe('white');
    
    timer.switchTimer();
    expect(timer.activePlayer).toBe('black');
  });

  test('should pause timer correctly', () => {
    timer.startTimer('white');
    expect(timer.activePlayer).toBe('white');
    
    timer.pauseTimer();
    expect(timer.activePlayer).toBeNull();
    expect(timer.timerInterval).toBeNull();
  });

  test('should detect time expiration', () => {
    expect(timer.isTimeExpired('white')).toBe(false);
    
    // Manually set time to 0
    timer.timers.white = 0;
    expect(timer.isTimeExpired('white')).toBe(true);
  });

  test('should stop all timers', () => {
    timer.startTimer('white');
    expect(timer.gameEnded).toBe(false);
    
    timer.stopAllTimers();
    expect(timer.gameEnded).toBe(true);
    expect(timer.timerInterval).toBeNull();
  });

  test('should reset timers to initial state', () => {
    timer.startTimer('white');
    timer.timers.white = 100000; // Simulate some time passed
    
    timer.resetTimers();
    expect(timer.getTimeRemaining('white')).toBe(300000);
    expect(timer.getTimeRemaining('black')).toBe(300000);
    expect(timer.gameEnded).toBe(false);
  });

  test('should create timer with static method', () => {
    const timer5min = GameTimer.createTimer('5min', whitePlayerId, blackPlayerId, mockIo, gameId);
    expect(timer5min.timeControl).toBe(300000);
    
    const timer10min = GameTimer.createTimer('10min', whitePlayerId, blackPlayerId, mockIo, gameId);
    expect(timer10min.timeControl).toBe(600000);
    
    timer5min.stopAllTimers();
    timer10min.stopAllTimers();
  });

  test('should throw error for invalid time control', () => {
    expect(() => {
      GameTimer.createTimer('15min', whitePlayerId, blackPlayerId, mockIo, gameId);
    }).toThrow('Invalid time control: 15min. Must be \'5min\' or \'10min\'');
  });

  test('should get timer state correctly', () => {
    const state = timer.getTimerState();
    expect(state).toEqual({
      timers: {
        white: 300000,
        black: 300000
      },
      activePlayer: null,
      gameEnded: false,
      timeControl: 300000
    });
  });
});