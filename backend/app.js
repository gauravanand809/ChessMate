const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { Chess } = require('chess.js');
const dbConnection = require('./config/database');
const { authenticateSocket } = require('./middleware/auth');
const { globalErrorHandler, notFoundHandler, handleSocketError } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimiter');
const GameTimer = require('./utils/GameTimer');
const GameCompletionService = require('./utils/GameCompletionService');
const Game = require('./models/Game');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Apply rate limiting to all API routes
app.use('/api', apiLimiter);

// Import routes
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);

// Game state
let games = new Map(); // gameId -> game state
let players = { 
  white: null, // Will store { socketId, userId, username, rating }
  black: null  // Will store { socketId, userId, username, rating }
};
let currentGame = new Chess();
let currentGameRecord = null; // Database game record
let spectators = []; // Will store array of { socketId, userId, username, rating }
let gameTimer = null; // Current game timer instance
let currentTimeControl = '5min'; // Default time control
let drawOffer = { // Draw offer state
  pending: false,
  offeredBy: null // 'white' or 'black'
};

// Add Socket.IO authentication middleware
io.use(authenticateSocket);

// Helper function to complete a game and update ratings/stats
async function completeCurrentGame(winner, endReason) {
  if (!currentGameRecord) {
    console.log('No database game record to complete');
    return null;
  }

  try {
    const result = await GameCompletionService.completeGame({
      gameId: currentGameRecord._id,
      winner: winner,
      endReason: endReason,
      finalFen: currentGame.fen()
    });

    console.log(`Game completed: ${winner} wins by ${endReason}`);
    console.log(`Rating changes - White: ${result.ratingChanges.white.change}, Black: ${result.ratingChanges.black.change}`);

    // Update player ratings in memory for display
    if (players.white) {
      players.white.rating = result.players.white.newRating;
    }
    if (players.black) {
      players.black.rating = result.players.black.newRating;
    }

    return result;
  } catch (error) {
    console.error('Error completing game:', error);
    return null;
  }
}

// Socket.IO connection handling
io.on("connection", function (socket) {
  console.log("New authenticated client connected:", socket.id, "User:", socket.user.username);

  // Handle player joining
  socket.on("joinGame", () => {
    try {
    const playerData = {
      socketId: socket.id,
      userId: socket.user.userId,
      username: socket.user.username,
      rating: socket.user.rating
    };

    if (!players.white) {
      players.white = playerData;
      socket.emit("playerRole", { 
        role: "white", 
        color: "white",
        player: {
          username: socket.user.username,
          rating: socket.user.rating
        }
      });
      console.log(`Player ${socket.user.username} (${socket.id}) joined as white`);
    } else if (!players.black) {
      players.black = playerData;
      socket.emit("playerRole", { 
        role: "black", 
        color: "black",
        player: {
          username: socket.user.username,
          rating: socket.user.rating
        }
      });
      console.log(`Player ${socket.user.username} (${socket.id}) joined as black`);
    } else {
      spectators.push(playerData);
      socket.emit("playerRole", { 
        role: "spectator", 
        color: null,
        player: {
          username: socket.user.username,
          rating: socket.user.rating
        }
      });
      console.log(`Player ${socket.user.username} (${socket.id}) joined as spectator`);
    }

    // Send current game state to the new player
    socket.emit("gameState", {
      fen: currentGame.fen(),
      pgn: currentGame.pgn(),
      turn: currentGame.turn(),
      gameOver: currentGame.isGameOver(),
      players: {
        white: players.white ? {
          username: players.white.username,
          rating: players.white.rating
        } : null,
        black: players.black ? {
          username: players.black.username,
          rating: players.black.rating
        } : null
      },
      timers: gameTimer ? gameTimer.getTimerState().timers : null,
      activeTimer: gameTimer ? gameTimer.getTimerState().activePlayer : null,
      timeControl: currentTimeControl
    });

    // Resume timer if both players are present and game is active
    if (players.white && players.black && gameTimer && !currentGame.isGameOver() && !gameTimer.getTimerState().activePlayer) {
      const currentTurn = currentGame.turn();
      const playerToResume = currentTurn === 'w' ? 'white' : 'black';
      gameTimer.startTimer(playerToResume);
      console.log(`Timer resumed for ${playerToResume} after player reconnection`);
    }
  });

  // Handle chess moves
  socket.on("move", async (move) => {
    // Verify the player is allowed to make this move
    const currentTurn = currentGame.turn();
    const isWhitePlayer = players.white && socket.id === players.white.socketId;
    const isBlackPlayer = players.black && socket.id === players.black.socketId;
    
    if ((currentTurn === 'w' && !isWhitePlayer) || (currentTurn === 'b' && !isBlackPlayer)) {
      socket.emit("moveError", { error: "Not your turn" });
      return;
    }

    try {
      const result = currentGame.move(move);
      if (result) {
        // Clear any pending draw offer when a move is made
        if (drawOffer.pending) {
          drawOffer.pending = false;
          drawOffer.offeredBy = null;
          
          // Notify all clients that the draw offer has expired
          io.emit("drawOfferExpired", {
            reason: "move_made"
          });
        }

        // Switch timer to opponent after successful move
        if (gameTimer && !currentGame.isGameOver()) {
          gameTimer.switchTimer();
        }

        // Broadcast the move to all clients
        io.emit("move", {
          move: result,
          fen: currentGame.fen(),
          pgn: currentGame.pgn(),
          turn: currentGame.turn(),
          gameOver: currentGame.isGameOver(),
          players: {
            white: players.white ? {
              username: players.white.username,
              rating: players.white.rating
            } : null,
            black: players.black ? {
              username: players.black.username,
              rating: players.black.rating
            } : null
          },
          timers: gameTimer ? gameTimer.getTimerState().timers : null,
          activeTimer: gameTimer ? gameTimer.getTimerState().activePlayer : null
        });

        // Check for game over conditions
        if (currentGame.isGameOver()) {
          // Stop timers when game ends
          if (gameTimer) {
            gameTimer.stopAllTimers();
          }

          let gameResult = "draw";
          let endReason = "draw";
          
          if (currentGame.isCheckmate()) {
            gameResult = currentTurn === 'w' ? 'black' : 'white';
            endReason = "checkmate";
          } else if (currentGame.isStalemate()) {
            endReason = "stalemate";
          } else if (currentGame.isThreefoldRepetition()) {
            endReason = "threefold_repetition";
          } else if (currentGame.isInsufficientMaterial()) {
            endReason = "insufficient_material";
          }

          // Complete the game and update ratings/stats
          const completionResult = await completeCurrentGame(gameResult, endReason);
          
          io.emit("gameOver", {
            result: gameResult,
            reason: endReason,
            timers: gameTimer ? gameTimer.getTimerState().timers : null,
            ratingChanges: completionResult ? completionResult.ratingChanges : null,
            players: {
              white: players.white ? {
                username: players.white.username,
                rating: players.white.rating
              } : null,
              black: players.black ? {
                username: players.black.username,
                rating: players.black.rating
              } : null
            }
          });
        }
      } else {
        socket.emit("moveError", { error: "Invalid move" });
      }
    } catch (error) {
      socket.emit("moveError", { error: "Invalid move format" });
    }
  });

  // Handle resignation
  socket.on("resign", async () => {
    try {
      // Verify the player is allowed to resign (must be an active player)
      const isWhitePlayer = players.white && socket.id === players.white.socketId;
      const isBlackPlayer = players.black && socket.id === players.black.socketId;
      
      if (!isWhitePlayer && !isBlackPlayer) {
        socket.emit("resignError", { error: "Only active players can resign" });
        return;
      }

      // Check if game is active
      if (currentGame.isGameOver()) {
        socket.emit("resignError", { error: "Game is already over" });
        return;
      }

      // Determine winner and loser
      const resigningPlayer = isWhitePlayer ? 'white' : 'black';
      const winner = resigningPlayer === 'white' ? 'black' : 'white';
      
      // Stop timers when game ends by resignation
      if (gameTimer) {
        gameTimer.stopAllTimers();
      }

      // Complete the game and update ratings/stats
      const completionResult = await completeCurrentGame(winner, "resignation");

      // Broadcast game over due to resignation
      io.emit("gameOver", {
        result: winner,
        reason: "resignation",
        resignedBy: resigningPlayer,
        players: {
          white: players.white ? {
            username: players.white.username,
            rating: players.white.rating
          } : null,
          black: players.black ? {
            username: players.black.username,
            rating: players.black.rating
          } : null
        },
        timers: gameTimer ? gameTimer.getTimerState().timers : null,
        ratingChanges: completionResult ? completionResult.ratingChanges : null
      });

      console.log(`Game ended by resignation: ${resigningPlayer} resigned, ${winner} wins`);
    } catch (error) {
      console.error('Error handling resignation:', error);
      socket.emit("resignError", { error: "Failed to process resignation" });
    }
  });

  // Handle draw offer
  socket.on("drawOffer", () => {
    // Verify the player is allowed to offer a draw (must be an active player)
    const isWhitePlayer = players.white && socket.id === players.white.socketId;
    const isBlackPlayer = players.black && socket.id === players.black.socketId;
    
    if (!isWhitePlayer && !isBlackPlayer) {
      socket.emit("drawOfferError", { error: "Only active players can offer draws" });
      return;
    }

    // Check if game is active
    if (currentGame.isGameOver()) {
      socket.emit("drawOfferError", { error: "Game is already over" });
      return;
    }

    // Check if there's already a pending draw offer
    if (drawOffer.pending) {
      socket.emit("drawOfferError", { error: "Draw offer already pending" });
      return;
    }

    // Determine which player is offering the draw
    const offeringPlayer = isWhitePlayer ? 'white' : 'black';
    const opponentPlayer = offeringPlayer === 'white' ? 'black' : 'white';
    
    // Set draw offer state
    drawOffer.pending = true;
    drawOffer.offeredBy = offeringPlayer;

    // Get opponent socket ID
    const opponentSocketId = opponentPlayer === 'white' ? players.white?.socketId : players.black?.socketId;
    
    // Notify the opponent about the draw offer
    if (opponentSocketId) {
      io.to(opponentSocketId).emit("drawOfferReceived", {
        offeredBy: offeringPlayer,
        offeredByUsername: offeringPlayer === 'white' ? players.white?.username : players.black?.username
      });
    }

    // Notify the offering player that the offer was sent
    socket.emit("drawOfferSent", {
      offeredTo: opponentPlayer,
      offeredToUsername: opponentPlayer === 'white' ? players.white?.username : players.black?.username
    });

    // Notify spectators about the draw offer
    spectators.forEach(spectator => {
      io.to(spectator.socketId).emit("drawOfferMade", {
        offeredBy: offeringPlayer,
        offeredByUsername: offeringPlayer === 'white' ? players.white?.username : players.black?.username
      });
    });

    console.log(`Draw offer made by ${offeringPlayer} (${offeringPlayer === 'white' ? players.white?.username : players.black?.username})`);
  });

  // Handle draw response (accept or decline)
  socket.on("drawResponse", async (response) => {
    // Verify there's a pending draw offer
    if (!drawOffer.pending) {
      socket.emit("drawResponseError", { error: "No pending draw offer" });
      return;
    }

    // Verify the player is the one who should respond to the draw offer
    const isWhitePlayer = players.white && socket.id === players.white.socketId;
    const isBlackPlayer = players.black && socket.id === players.black.socketId;
    
    if (!isWhitePlayer && !isBlackPlayer) {
      socket.emit("drawResponseError", { error: "Only active players can respond to draw offers" });
      return;
    }

    const respondingPlayer = isWhitePlayer ? 'white' : 'black';
    
    // Check if the responding player is not the one who offered the draw
    if (drawOffer.offeredBy === respondingPlayer) {
      socket.emit("drawResponseError", { error: "Cannot respond to your own draw offer" });
      return;
    }

    // Check if game is still active
    if (currentGame.isGameOver()) {
      socket.emit("drawResponseError", { error: "Game is already over" });
      return;
    }

    if (response.accept === true) {
      // Draw accepted - end the game as a draw
      
      // Stop timers when game ends by draw agreement
      if (gameTimer) {
        gameTimer.stopAllTimers();
      }

      // Clear draw offer state
      drawOffer.pending = false;
      drawOffer.offeredBy = null;

      // Complete the game and update ratings/stats
      const completionResult = await completeCurrentGame("draw", "draw_agreement");

      // Broadcast game over due to draw agreement
      io.emit("gameOver", {
        result: "draw",
        reason: "draw_agreement",
        players: {
          white: players.white ? {
            username: players.white.username,
            rating: players.white.rating
          } : null,
          black: players.black ? {
            username: players.black.username,
            rating: players.black.rating
          } : null
        },
        timers: gameTimer ? gameTimer.getTimerState().timers : null,
        ratingChanges: completionResult ? completionResult.ratingChanges : null
      });

      console.log(`Game ended by draw agreement`);
    } else {
      // Draw declined
      
      // Clear draw offer state
      drawOffer.pending = false;
      const offeringPlayer = drawOffer.offeredBy;
      drawOffer.offeredBy = null;

      // Get offering player socket ID
      const offeringPlayerSocketId = offeringPlayer === 'white' ? players.white?.socketId : players.black?.socketId;
      
      // Notify the offering player that the draw was declined
      if (offeringPlayerSocketId) {
        io.to(offeringPlayerSocketId).emit("drawOfferDeclined", {
          declinedBy: respondingPlayer,
          declinedByUsername: respondingPlayer === 'white' ? players.white?.username : players.black?.username
        });
      }

      // Notify the declining player that they declined the offer
      socket.emit("drawOfferDeclinedByYou", {
        originalOfferer: offeringPlayer,
        originalOffererUsername: offeringPlayer === 'white' ? players.white?.username : players.black?.username
      });

      // Notify spectators about the declined draw offer
      spectators.forEach(spectator => {
        io.to(spectator.socketId).emit("drawOfferDeclined", {
          declinedBy: respondingPlayer,
          declinedByUsername: respondingPlayer === 'white' ? players.white?.username : players.black?.username,
          originalOfferer: offeringPlayer,
          originalOffererUsername: offeringPlayer === 'white' ? players.white?.username : players.black?.username
        });
      });

      console.log(`Draw offer declined by ${respondingPlayer} (${respondingPlayer === 'white' ? players.white?.username : players.black?.username})`);
    }
  });

  // Handle new game request with optional time control
  socket.on("newGame", async (data = {}) => {
    try {
      // Extract time control from data, default to 5min
      const timeControl = data.timeControl || '5min';
      currentTimeControl = timeControl;
      
      // Reset game state
      currentGame = new Chess();
      
      // Reset draw offer state
      drawOffer.pending = false;
      drawOffer.offeredBy = null;
      
      // Stop existing timer if any
      if (gameTimer) {
        gameTimer.stopAllTimers();
        gameTimer = null;
      }
      
      // Create database game record if both players are present
      if (players.white && players.black) {
        const timeControlMs = timeControl === '10min' ? 600000 : 300000;
        
        currentGameRecord = new Game({
          players: {
            white: {
              userId: players.white.userId,
              username: players.white.username,
              rating: players.white.rating,
              timeRemaining: timeControlMs
            },
            black: {
              userId: players.black.userId,
              username: players.black.username,
              rating: players.black.rating,
              timeRemaining: timeControlMs
            }
          },
          status: 'active',
          timeControl: timeControlMs,
          gameState: {
            initialFen: currentGame.fen(),
            pgn: currentGame.pgn(),
            currentTurn: 'w'
          }
        });
        
        await currentGameRecord.save();
        console.log(`Database game record created: ${currentGameRecord._id}`);
        
        // Create new timer with timeout callback
        try {
          const timeoutCallback = async (winner, expiredPlayer) => {
            return await completeCurrentGame(winner, "timeout");
          };
          
          gameTimer = GameTimer.createTimer(
            timeControl,
            players.white.userId,
            players.black.userId,
            io,
            'current-game',
            timeoutCallback
          );
          
          // Start timer for white player (white always goes first)
          gameTimer.startTimer('white');
          console.log(`New game started with ${timeControl} time control, timer started for white`);
        } catch (error) {
          console.error('Error creating game timer:', error);
          socket.emit("gameError", { error: "Invalid time control" });
          return;
        }
      } else {
        currentGameRecord = null;
      }
      
      // Broadcast new game to all clients
      io.emit("newGameStarted", {
        fen: currentGame.fen(),
        pgn: currentGame.pgn(),
        turn: currentGame.turn(),
        gameOver: false,
        players: {
          white: players.white ? {
            username: players.white.username,
            rating: players.white.rating
          } : null,
          black: players.black ? {
            username: players.black.username,
            rating: players.black.rating
          } : null
        },
        timers: gameTimer ? gameTimer.getTimerState().timers : null,
        activeTimer: gameTimer ? gameTimer.getTimerState().activePlayer : null,
        timeControl: timeControl
      });
      
      console.log("New game started");
    } catch (error) {
      console.error('Error starting new game:', error);
      socket.emit("gameError", { error: "Failed to start new game" });
    }
  });

  // Handle disconnection
  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id, "User:", socket.user.username);
    
    // Remove player from game
    if (players.white && players.white.socketId === socket.id) {
      const disconnectedPlayer = players.white;
      players.white = null;
      
      // Pause timer when a player disconnects during active game
      if (gameTimer && !currentGame.isGameOver()) {
        gameTimer.pauseTimer();
        console.log("Timer paused due to player disconnection");
      }
      
      io.emit("playerDisconnected", { 
        player: "white",
        username: disconnectedPlayer.username,
        rating: disconnectedPlayer.rating,
        timers: gameTimer ? gameTimer.getTimerState().timers : null
      });
      console.log(`White player ${disconnectedPlayer.username} disconnected`);
    } else if (players.black && players.black.socketId === socket.id) {
      const disconnectedPlayer = players.black;
      players.black = null;
      
      // Pause timer when a player disconnects during active game
      if (gameTimer && !currentGame.isGameOver()) {
        gameTimer.pauseTimer();
        console.log("Timer paused due to player disconnection");
      }
      
      io.emit("playerDisconnected", { 
        player: "black",
        username: disconnectedPlayer.username,
        rating: disconnectedPlayer.rating,
        timers: gameTimer ? gameTimer.getTimerState().timers : null
      });
      console.log(`Black player ${disconnectedPlayer.username} disconnected`);
    } else {
      // Remove from spectators
      const spectatorIndex = spectators.findIndex(spec => spec.socketId === socket.id);
      if (spectatorIndex !== -1) {
        const disconnectedSpectator = spectators[spectatorIndex];
        spectators.splice(spectatorIndex, 1);
        console.log(`Spectator ${disconnectedSpectator.username} disconnected`);
      }
    }
  });
});

// Basic API routes
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Chess game server is running',
    timestamp: new Date().toISOString(),
    database: dbConnection.getConnectionStatus()
  });
});

// Error handling middleware (must be after all routes)
app.use(notFoundHandler);
app.use(globalErrorHandler);

const PORT = process.env.PORT || 3001;

// Initialize database connection and start server
async function startServer() {
  try {
    // Connect to MongoDB
    await dbConnection.connect();
    
    // Start the server
    server.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📊 Database status:`, dbConnection.getConnectionStatus());
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();

module.exports = { app, server, io };
