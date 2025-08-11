# Design Document

## Overview

This design document outlines the architecture for enhancing the existing Socket.IO-based chess game with authentication, player profiles, rating system, timer functionality, and game controls. The design maintains the current real-time gameplay experience while adding persistent user data, competitive features, and enhanced game flow controls.

## Architecture

### Current Architecture
- **Frontend**: Vanilla JavaScript with Socket.IO client, drag-and-drop chess interface
- **Backend**: Express.js server with Socket.IO for real-time communication
- **Game Logic**: Chess.js library for move validation and game state

### Enhanced MERN Stack Architecture
- **MongoDB**: Database for user accounts, game history, statistics, and ratings
- **Express.js**: RESTful API server with Socket.IO for real-time game communication
- **React.js**: Modern frontend with components for authentication, game board, profiles, and timers
- **Node.js**: Runtime environment with additional packages:
  - Mongoose for MongoDB ODM
  - JWT for authentication
  - bcrypt for password hashing
  - Socket.IO for real-time communication

## MERN Stack Components and Interfaces

### Frontend (React.js) Components

#### Authentication Components
- `LoginForm`: User login with JWT token handling
- `RegisterForm`: New user registration
- `AuthProvider`: Context provider for authentication state
- `ProtectedRoute`: Route wrapper requiring authentication

#### Game Components
- `ChessBoard`: Enhanced chess board with React state management
- `GameTimer`: Real-time timer display component
- `GameControls`: Draw offer, resignation, and new game buttons
- `PlayerInfo`: Display player names, ratings, and statistics
- `GameHistory`: Move history and game notation display

#### Profile Components
- `UserProfile`: Display user statistics and rating history
- `Leaderboard`: Top-rated players display
- `GameHistory`: Past games with results and analysis

### Backend (Express.js + Node.js) Components

#### API Routes (Express.js)
- `POST /api/auth/register`: User registration
- `POST /api/auth/login`: User authentication
- `GET /api/auth/profile`: Get current user profile
- `PUT /api/auth/profile`: Update user profile
- `GET /api/users/:id`: Get public user profile
- `GET /api/leaderboard`: Get top-rated players
- `GET /api/games/history/:userId`: Get user's game history

### 1. Authentication System (MERN Implementation)

#### User Model
```javascript
{
  _id: ObjectId,
  username: String (unique),
  email: String (unique),
  passwordHash: String,
  rating: Number (default: 1200),
  stats: {
    gamesPlayed: Number,
    wins: Number,
    losses: Number,
    draws: Number
  },
  createdAt: Date,
  lastActive: Date
}
```

#### JWT Payload
```javascript
{
  userId: String,
  username: String,
  rating: Number,
  iat: Number,
  exp: Number
}
```

#### React Authentication Flow
```javascript
// AuthContext for global state management
const AuthContext = createContext();

// Login component with form handling
const LoginForm = () => {
  const [credentials, setCredentials] = useState({});
  const { login } = useAuth();
  
  const handleSubmit = async (e) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    });
    const data = await response.json();
    if (data.token) {
      login(data.token, data.user);
    }
  };
};
```

#### Express.js Authentication Middleware
- HTTP routes: Verify JWT tokens in Authorization header
- Socket.IO: Verify JWT tokens during connection handshake
- Token storage in localStorage on React frontend
- Automatic token refresh mechanism

### 2. Enhanced Game State Management (React + Socket.IO)

#### Game Session Model
```javascript
{
  _id: ObjectId,
  players: {
    white: {
      userId: ObjectId,
      username: String,
      rating: Number,
      timeRemaining: Number (milliseconds)
    },
    black: {
      userId: ObjectId,
      username: String,
      rating: Number,
      timeRemaining: Number (milliseconds)
    }
  },
  gameState: {
    fen: String,
    pgn: String,
    status: String, // 'active', 'checkmate', 'timeout', 'resignation', 'draw'
    winner: String, // 'white', 'black', 'draw', null
    currentTurn: String,
    moveHistory: Array
  },
  timeControl: Number, // 300000 (5min) or 600000 (10min) in milliseconds
  timers: {
    whiteTimer: Number,
    blackTimer: Number,
    lastMoveTime: Date,
    activePlayer: String
  },
  gameControls: {
    drawOffered: {
      by: String, // 'white' or 'black'
      pending: Boolean
    },
    resignationRequested: Boolean
  },
  startTime: Date,
  endTime: Date
}
```

#### React Game State Management
```javascript
// Game context for managing chess game state
const GameContext = createContext();

const ChessGame = () => {
  const [gameState, setGameState] = useState({
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    players: { white: null, black: null },
    timers: { white: 300000, black: 300000 },
    currentTurn: 'w',
    gameStatus: 'waiting'
  });
  
  const socket = useSocket();
  
  useEffect(() => {
    socket.on('gameState', (newState) => {
      setGameState(newState);
    });
    
    socket.on('timerUpdate', (timers) => {
      setGameState(prev => ({ ...prev, timers }));
    });
  }, [socket]);
};
```

### 3. Timer System (React + Node.js)

#### React Timer Component
```javascript
const GameTimer = ({ timeRemaining, isActive, player }) => {
  const [displayTime, setDisplayTime] = useState(timeRemaining);
  
  useEffect(() => {
    if (isActive && displayTime > 0) {
      const interval = setInterval(() => {
        setDisplayTime(prev => Math.max(0, prev - 1000));
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isActive, displayTime]);
  
  const formatTime = (ms) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };
  
  return (
    <div className={`timer ${isActive ? 'active' : ''}`}>
      <span>{player}: {formatTime(displayTime)}</span>
    </div>
  );
};
```

#### Node.js Timer Manager Class
```javascript
class GameTimer {
  constructor(timeControl, whitePlayerId, blackPlayerId)
  startTimer(player)
  pauseTimer(player)
  switchTimer()
  getTimeRemaining(player)
  isTimeExpired(player)
  stopAllTimers()
  broadcastTimerUpdate(io, gameId)
}
```

#### Timer Events
- `timerUpdate`: Broadcast remaining time every second
- `timeExpired`: Triggered when a player's time reaches zero
- `timerPaused`: When game is paused (draw offer, etc.)

### 4. Rating System (Node.js Backend)

#### ELO Rating Calculator
```javascript
class RatingCalculator {
  static calculateNewRatings(whiteRating, blackRating, result)
  static getExpectedScore(playerRating, opponentRating)
  static updatePlayerRatings(winnerId, loserId, isDraw)
}
```

#### Rating Update Rules
- K-factor: 32 for new players (< 30 games), 16 for established players
- Result values: Win = 1, Draw = 0.5, Loss = 0
- Minimum rating: 100, Maximum rating: 3000

### 5. Game Controls (React Components)

#### React Game Controls Component
```javascript
const GameControls = ({ gameState, onDrawOffer, onResign }) => {
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [drawOfferPending, setDrawOfferPending] = useState(false);
  
  return (
    <div className="game-controls">
      <button 
        onClick={() => onDrawOffer()}
        disabled={drawOfferPending || gameState.status !== 'active'}
      >
        Offer Draw
      </button>
      
      <button 
        onClick={() => setShowResignConfirm(true)}
        disabled={gameState.status !== 'active'}
      >
        Resign
      </button>
      
      {showResignConfirm && (
        <ConfirmDialog
          message="Are you sure you want to resign?"
          onConfirm={() => onResign()}
          onCancel={() => setShowResignConfirm(false)}
        />
      )}
    </div>
  );
};
```

#### Draw System Features
- Draw offer button available during active games
- Opponent receives notification with accept/decline options
- Automatic draw detection for stalemate, insufficient material, threefold repetition
- Draw offer expires after opponent's next move

#### Resignation System Features
- Resignation button with confirmation dialog
- Immediate game termination upon confirmation
- Proper rating and statistics updates

## Data Models (MongoDB with Mongoose)

### User Schema (MongoDB)
```javascript
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, minlength: 3, maxlength: 20 },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  rating: { type: Number, default: 1200, min: 100, max: 3000 },
  stats: {
    gamesPlayed: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    draws: { type: Number, default: 0 }
  },
  createdAt: { type: Date, default: Date.now },
  lastActive: { type: Date, default: Date.now }
});
```

### Game Schema (MongoDB)
```javascript
const gameSchema = new mongoose.Schema({
  players: {
    white: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      username: String,
      rating: Number,
      timeRemaining: Number
    },
    black: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      username: String,
      rating: Number,
      timeRemaining: Number
    }
  },
  finalFen: String,
  pgn: String,
  result: { type: String, enum: ['white', 'black', 'draw'] },
  endReason: { type: String, enum: ['checkmate', 'timeout', 'resignation', 'draw_agreement', 'stalemate'] },
  timeControl: Number,
  startTime: { type: Date, default: Date.now },
  endTime: Date,
  ratingChanges: {
    white: Number,
    black: Number
  }
});
```

## Error Handling

### Authentication Errors
- Invalid credentials: Return 401 with error message
- Expired tokens: Return 401 with refresh token instruction
- Missing tokens: Return 401 with login requirement

### Game Errors
- Invalid moves: Emit `moveError` to client with validation message
- Timer expiration: Automatically end game and update ratings
- Connection drops: Pause timer, allow reconnection within 60 seconds
- Duplicate actions: Prevent multiple draw offers, resignations

### Database Errors
- Connection failures: Retry with exponential backoff
- Validation errors: Return specific field error messages
- Duplicate key errors: Return user-friendly conflict messages

## Testing Strategy

### Unit Tests
- Authentication middleware functionality
- Rating calculation accuracy
- Timer management operations
- Move validation integration
- Database model validations

### Integration Tests
- Complete authentication flow (register → login → play)
- Game lifecycle with timers (start → moves → end)
- Rating updates after game completion
- Draw offer and resignation workflows
- Socket.IO event handling

### End-to-End Tests
- Two-player game scenarios with different time controls
- Authentication persistence across sessions
- Profile statistics accuracy after multiple games
- Timer expiration handling
- Connection drop and reconnection scenarios

### Performance Tests
- Concurrent game sessions (target: 100+ simultaneous games)
- Database query optimization for leaderboards
- Memory usage with active timers
- Socket.IO message throughput

## Security Considerations

### Authentication Security
- Password hashing with bcrypt (minimum 12 rounds)
- JWT secret stored in environment variables
- Token expiration: 24 hours for access tokens
- Rate limiting on login attempts (5 attempts per 15 minutes)

### Game Security
- Move validation on server side only
- User authorization for game actions
- Prevention of spectators making moves
- Socket.IO namespace isolation per game room

### Data Protection
- Input sanitization for usernames and messages
- SQL injection prevention through Mongoose
- XSS protection in frontend rendering
- CORS configuration for production deployment


