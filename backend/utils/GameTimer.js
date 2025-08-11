/**
 * GameTimer class for managing chess game timers
 * Supports 5-minute and 10-minute time controls
 */
class GameTimer {
  constructor(timeControl, whitePlayerId, blackPlayerId, io, gameId, onTimeoutCallback = null) {
    // Time control in milliseconds (5 min = 300000ms, 10 min = 600000ms)
    this.timeControl = timeControl;
    this.whitePlayerId = whitePlayerId;
    this.blackPlayerId = blackPlayerId;
    this.io = io;
    this.gameId = gameId;
    this.onTimeoutCallback = onTimeoutCallback;
    
    // Initialize timers with full time
    this.timers = {
      white: timeControl,
      black: timeControl
    };
    
    // Track active timer and intervals
    this.activePlayer = null;
    this.timerInterval = null;
    this.lastUpdateTime = null;
    this.gameEnded = false;
    
    // Timer update frequency (1 second)
    this.updateInterval = 1000;
  }

  /**
   * Start the timer for the specified player
   * @param {string} player - 'white' or 'black'
   */
  startTimer(player) {
    if (this.gameEnded || !['white', 'black'].includes(player)) {
      return;
    }

    // Stop any existing timer
    this.pauseTimer();
    
    this.activePlayer = player;
    this.lastUpdateTime = Date.now();
    
    // Start countdown interval
    this.timerInterval = setInterval(() => {
      this.updateTimer();
    }, this.updateInterval);
    
    console.log(`Timer started for ${player}`);
  }

  /**
   * Pause the currently active timer
   */
  pauseTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
      
      // Update the timer one last time before pausing
      if (this.activePlayer && this.lastUpdateTime) {
        this.updateActivePlayerTime();
      }
      
      console.log(`Timer paused for ${this.activePlayer}`);
      this.activePlayer = null;
      this.lastUpdateTime = null;
    }
  }

  /**
   * Switch timer from current player to opponent
   */
  switchTimer() {
    if (this.gameEnded) {
      return;
    }

    const currentPlayer = this.activePlayer;
    const nextPlayer = currentPlayer === 'white' ? 'black' : 'white';
    
    // Pause current timer and start next player's timer
    this.pauseTimer();
    this.startTimer(nextPlayer);
    
    console.log(`Timer switched from ${currentPlayer} to ${nextPlayer}`);
  }

  /**
   * Update the active player's remaining time
   */
  updateActivePlayerTime() {
    if (!this.activePlayer || !this.lastUpdateTime || this.gameEnded) {
      return;
    }

    const now = Date.now();
    const elapsed = now - this.lastUpdateTime;
    
    // Subtract elapsed time from active player's timer
    this.timers[this.activePlayer] = Math.max(0, this.timers[this.activePlayer] - elapsed);
    this.lastUpdateTime = now;
    
    // Check for time expiration
    if (this.timers[this.activePlayer] <= 0) {
      this.handleTimeExpiration();
    }
  }

  /**
   * Internal method to update timer and broadcast to clients
   */
  updateTimer() {
    this.updateActivePlayerTime();
    this.broadcastTimerUpdate();
  }

  /**
   * Get remaining time for a player
   * @param {string} player - 'white' or 'black'
   * @returns {number} Remaining time in milliseconds
   */
  getTimeRemaining(player) {
    if (!['white', 'black'].includes(player)) {
      return 0;
    }
    return this.timers[player];
  }

  /**
   * Check if a player's time has expired
   * @param {string} player - 'white' or 'black'
   * @returns {boolean} True if time expired
   */
  isTimeExpired(player) {
    return this.getTimeRemaining(player) <= 0;
  }

  /**
   * Handle time expiration for the active player
   */
  async handleTimeExpiration() {
    if (this.gameEnded) {
      return;
    }

    const expiredPlayer = this.activePlayer;
    const winner = expiredPlayer === 'white' ? 'black' : 'white';
    
    console.log(`Time expired for ${expiredPlayer}, ${winner} wins`);
    
    // Stop all timers
    this.stopAllTimers();
    
    // Call timeout callback if provided
    let completionResult = null;
    if (this.onTimeoutCallback) {
      try {
        completionResult = await this.onTimeoutCallback(winner, expiredPlayer);
      } catch (error) {
        console.error('Error in timeout callback:', error);
      }
    }
    
    // Broadcast game over due to timeout
    this.io.emit("gameOver", {
      result: winner,
      reason: "timeout",
      expiredPlayer: expiredPlayer,
      timers: this.timers,
      ratingChanges: completionResult ? completionResult.ratingChanges : null
    });
  }

  /**
   * Stop all timers and mark game as ended
   */
  stopAllTimers() {
    this.gameEnded = true;
    this.pauseTimer();
    console.log("All timers stopped");
  }

  /**
   * Broadcast current timer state to all clients
   */
  broadcastTimerUpdate() {
    if (this.gameEnded) {
      return;
    }

    this.io.emit("timerUpdate", {
      timers: {
        white: this.timers.white,
        black: this.timers.black
      },
      activePlayer: this.activePlayer,
      gameId: this.gameId
    });
  }

  /**
   * Get current timer state
   * @returns {object} Current timer state
   */
  getTimerState() {
    return {
      timers: {
        white: this.timers.white,
        black: this.timers.black
      },
      activePlayer: this.activePlayer,
      gameEnded: this.gameEnded,
      timeControl: this.timeControl
    };
  }

  /**
   * Reset timers to initial state
   */
  resetTimers() {
    this.stopAllTimers();
    this.timers = {
      white: this.timeControl,
      black: this.timeControl
    };
    this.gameEnded = false;
    console.log("Timers reset to initial state");
  }

  /**
   * Static method to create timer with standard time controls
   * @param {string} timeControlType - '5min' or '10min'
   * @param {string} whitePlayerId - White player ID
   * @param {string} blackPlayerId - Black player ID
   * @param {object} io - Socket.IO instance
   * @param {string} gameId - Game ID
   * @param {function} onTimeoutCallback - Optional callback for timeout events
   * @returns {GameTimer} New GameTimer instance
   */
  static createTimer(timeControlType, whitePlayerId, blackPlayerId, io, gameId, onTimeoutCallback = null) {
    const timeControls = {
      '5min': 5 * 60 * 1000,  // 5 minutes in milliseconds
      '10min': 10 * 60 * 1000 // 10 minutes in milliseconds
    };

    const timeControl = timeControls[timeControlType];
    if (!timeControl) {
      throw new Error(`Invalid time control: ${timeControlType}. Must be '5min' or '10min'`);
    }

    return new GameTimer(timeControl, whitePlayerId, blackPlayerId, io, gameId, onTimeoutCallback);
  }
}

module.exports = GameTimer;