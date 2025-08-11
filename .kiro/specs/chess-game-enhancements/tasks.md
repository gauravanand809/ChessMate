# Implementation Plan

- [x] 1. Set up MERN stack project structure and enhance existing code

  - Reorganize existing app.js and chessgame.js into proper MERN structure
  - Install additional dependencies: mongoose, bcrypt, jsonwebtoken, react, axios
  - Keep existing Socket.IO and chess.js functionality intact
  - Set up environment variables for JWT secret and MongoDB connection
  - _Requirements: 1.2, 1.3_

- [x] 2. Implement MongoDB database models and connection

  - [x] 2.1 Set up MongoDB connection with Mongoose

    - Create database connection utility with error handling
    - Configure connection options for development and production

    - _Requirements: 1.2, 2.1_

  - [x] 2.2 Create User model with authentication fields

    - Implement User schema with username, email, passwordHash, rating, and stats
    - Add validation rules for username length, email format, and rating bounds
    - Create indexes for username and email uniqueness
    - _Requirements: 1.1, 1.2, 2.1, 3.1_

  - [x] 2.3 Create Game model for storing game history

    - Implement Game schema with players, game state, timers, and results
    - Add references to User model for player associations
    - Include fields for rating changes and end reasons
    - _Requirements: 2.1, 3.1, 4.1, 5.1, 6.1_

- [x] 3. Build authentication system backend

  - [x] 3.1 Implement user registration endpoint

    - Create POST /api/auth/register route with input validation
    - Hash passwords using bcrypt with minimum 12 rounds
    - Generate JWT token upon successful registration
    - Handle duplicate username/email errors
    - _Requirements: 1.1, 1.2_

  - [x] 3.2 Implement user login endpoint

    - Create POST /api/auth/login route with credential validation
    - Compare hashed passwords using bcrypt
    - Generate JWT token for valid credentials
    - Return appropriate error messages for invalid attempts
    - _Requirements: 1.3, 1.4_

  - [x] 3.3 Create JWT authentication middleware

    - Implement middleware to verify JWT tokens in Authorization header
    - Extract user information from valid tokens
    - Handle expired and invalid token scenarios
    - _Requirements: 1.5, 1.6_

- [x] 4. Enhance existing Socket.IO server (app.js) with authentication

  - [x] 4.1 Add JWT verification to existing Socket.IO connection handler

    - Modify the existing `io.on("connection", function (socket)` handler in app.js
    - Add JWT token verification before assigning player roles
    - Extract user information from authenticated connections
    - Keep existing player assignment logic but enhance with user data
    - _Requirements: 1.6_

  - [x] 4.2 Update existing game session management with user data

    - Enhance the existing `players = { white: null, black: null }` structure
    - Store authenticated user IDs, usernames, and ratings instead of just socket IDs
    - Modify existing disconnect handler to properly clean up user sessions
    - _Requirements: 2.1, 3.1_

- [x] 5. Implement timer system on backend

  - [x] 5.1 Create GameTimer class for server-side timer management

    - Implement timer initialization with 5-minute and 10-minute options
    - Add methods for starting, pausing, and switching timers
    - Include time expiration detection and handling
    - _Requirements: 4.1, 4.2, 4.4_

  - [x] 5.2 Integrate timers with existing game state and Socket.IO in app.js

    - Enhance existing `socket.on("move", (move)` handler to switch timers
    - Start timers when games begin, building on existing newGame logic
    - Add timer update broadcasts using existing `io.emit` pattern
    - Extend existing checkmate detection to include timeout scenarios
    - _Requirements: 4.2, 4.3, 4.5, 4.7_

- [x] 6. Add game control features to existing app.js Socket.IO handlers

  - [x] 6.1 Add resignation functionality to existing Socket.IO structure

    - Add new `socket.on("resign", ...)` handler alongside existing move handler
    - Use existing `io.emit("gameOver", ...)` pattern for resignation notifications
    - Integrate with existing game state management and player tracking
    - _Requirements: 5.1, 5.3, 5.4, 5.5_

  - [x] 6.2 Add draw offer system to existing Socket.IO structure

    - Add new `socket.on("drawOffer", ...)` and `socket.on("drawResponse", ...)` handlers
    - Use existing player validation logic to ensure only active players can offer draws
    - Integrate with existing `io.emit` pattern for draw notifications
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6_

- [x] 7. Create rating system and game completion logic

  - [x] 7.1 Implement ELO rating calculation service

    - Create RatingCalculator class with ELO algorithm
    - Calculate expected scores based on rating differences
    - Apply K-factor rules for new vs established players
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 7.2 Update ratings and statistics after games

    - Calculate new ratings when games end (checkmate, timeout, resignation, draw)
    - Update user statistics (games played, wins, losses, draws)
    - Save game records with rating changes to database
    - _Requirements: 3.4, 3.5, 2.2_

- [x] 8. Build React frontend authentication components

  - [x] 8.1 Create authentication context and provider

    - Implement AuthContext with login, logout, and user state
    - Create AuthProvider component with JWT token management

    - Add token storage and retrieval from localStorage
    - _Requirements: 1.1, 1.6, 1.7_

  - [x] 8.2 Build login and registration forms

    - Create LoginForm component with form validation
    - Create RegisterForm component with input validation
    - Implement API calls to backend authentication endpoints
    - Handle authentication errors and success states
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 8.3 Create protected route wrapper

    - Implement ProtectedRoute component requiring authentication
    - Redirect unauthenticated users to login page
    - Verify JWT token validity on route access
    - _Requirements: 1.5, 1.6_

- [x] 9. Convert existing chessgame.js to React components

  - [x] 9.1 Create ChessBoard React component from existing chessgame.js

    - Convert existing `renderBoard()` function to React component with JSX
    - Migrate existing drag-and-drop logic (`dragstart`, `dragend`, `drop` events) to React
    - Keep existing `handleMove()` function logic but adapt for React state
    - Preserve existing `getPieceUnicode()` function and board flipping logic
    - _Requirements: 4.3, 5.1, 6.1_

  - [x] 9.2 Build GameTimer React component

    - Create timer display component showing MM:SS format
    - Implement real-time countdown with useEffect hooks
    - Add visual indicators for active player's timer
    - Handle timer updates from Socket.IO events
    - _Requirements: 4.5, 4.7_

  - [x] 9.3 Enhance existing game controls and convert to React

    - Convert existing "new-game-button" from chessgame.js to React component
    - Add draw offer button with pending state management
    - Implement resignation button with confirmation dialog
    - Migrate existing `socket.on("gameOver")` and `socket.on("newGameStarted")` handlers to React
    - _Requirements: 5.1, 5.2, 6.1, 6.2_

- [x] 10. Build user profile and statistics components

  - [x] 10.1 Create UserProfile component

    - Display user statistics (games played, wins, losses, draws)
    - Show current rating and rating history
    - Add profile editing functionality for basic information
    - _Requirements: 2.1, 2.3, 3.5_

  - [x] 10.2 Implement leaderboard component

    - Create API endpoint for fetching top-rated players
    - Build Leaderboard component displaying ranked users
    - Add pagination for large user lists
    - _Requirements: 2.3, 3.5_

- [x] 11. Add game time control selection to existing new game functionality


  - [x] 11.1 Enhance existing new game interface with time control selection

    - Add radio buttons or dropdown for 5-minute and 10-minute games to existing UI
    - Modify existing new game button click handler to include time control
    - Display selected time control in game interface
    - _Requirements: 4.1_

  - [x] 11.2 Integrate time control with existing newGame Socket.IO event

    - Modify existing `socket.on("newGame", ...)` handler in app.js to accept time control
    - Update existing `socket.emit("newGame")` call in chessgame.js to send time control
    - Initialize timers with selected time control duration
    - _Requirements: 4.1, 4.2_

- [-] 12. Implement comprehensive error handling and testing







  - [ ] 12.1 Add error handling for all API endpoints





    - Implement try-catch blocks for database operations
    - Return appropriate HTTP status codes and error messages
    - Handle validation errors and constraint violations
    - _Requirements: 1.4, 2.4_

  - [ ] 12.2 Add client-side error handling

    - Implement error boundaries for React components
    - Handle API call failures with user-friendly messages
    - Add loading states for asynchronous operations
    - _Requirements: 1.4, 2.4_

  - [ ] 12.3 Create unit tests for core functionality
    - Write tests for authentication middleware and endpoints
    - Test rating calculation accuracy with various scenarios
    - Test timer functionality and game state management
    - _Requirements: 3.2, 4.4, 5.4_

- [ ] 13. Final integration and deployment preparation

  - [ ] 13.1 Connect all enhanced components and test complete user flows

    - Test full authentication flow from registration to gameplay using enhanced app.js
    - Verify timer functionality works with existing chess game logic
    - Test rating updates and statistics accuracy after games
    - Validate draw offers and resignation workflows integrate properly with existing game flow
    - Ensure existing drag-and-drop chess functionality works with new React components
    - _Requirements: 1.1-1.7, 2.1-2.4, 3.1-3.5, 4.1-4.7, 5.1-5.5, 6.1-6.6_

  - [ ] 13.2 Optimize performance and add production configurations
    - Configure production database connections
    - Add environment-specific configurations
    - Optimize React build for production deployment
    - _Requirements: All requirements_
