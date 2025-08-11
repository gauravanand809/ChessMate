# Chess Game - MERN Stack Application

A real-time chess game built with the MERN stack (MongoDB, Express.js, React, Node.js) featuring authentication, rating system, timers, and game controls.

## Features

- Real-time chess gameplay using Socket.IO
- User authentication and profiles
- ELO rating system
- Timed games (5-minute and 10-minute options)
- Game controls (resignation, draw offers)
- Player statistics and leaderboard

## Project Structure

```
chess-game/
├── backend/                 # Express.js server
│   ├── app.js              # Main server file with Socket.IO
│   ├── package.json        # Backend dependencies
│   ├── .env                # Environment variables
│   └── .env.example        # Environment variables template
├── frontend/               # React application
│   ├── src/
│   │   ├── App.js          # Main React component
│   │   ├── chessgame.js    # Chess game logic
│   │   ├── index.js        # React entry point
│   │   └── ...
│   ├── public/
│   └── package.json        # Frontend dependencies
└── README.md
```

## Setup Instructions

### Prerequisites

- Node.js (v14 or higher)
- MongoDB (local installation or MongoDB Atlas)
- npm or yarn

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Copy the environment variables template:
   ```bash
   cp .env.example .env
   ```

4. Update the `.env` file with your configuration:
   - Set `MONGODB_URI` to your MongoDB connection string
   - Change `JWT_SECRET` to a secure random string
   - Adjust other settings as needed

5. Start the backend server:
   ```bash
   npm run dev
   ```

   The server will run on http://localhost:3001

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the React development server:
   ```bash
   npm start
   ```

   The frontend will run on http://localhost:3000

### MongoDB Setup

Make sure MongoDB is running on your system. If using a local installation:

```bash
mongod
```

The application will create a database named `chessgame` automatically.

## Development

### Running in Development Mode

1. Start MongoDB (if using local installation)
2. Start the backend server: `cd backend && npm run dev`
3. Start the frontend server: `cd frontend && npm start`
4. Open http://localhost:3000 in your browser

### Available Scripts

#### Backend
- `npm start` - Start the production server
- `npm run dev` - Start the development server with nodemon
- `npm test` - Run tests

#### Frontend
- `npm start` - Start the development server
- `npm run build` - Build for production
- `npm test` - Run tests

## Current Implementation Status

This is the initial MERN stack setup with basic chess functionality. The following features are implemented:

- ✅ Basic Express.js server with Socket.IO
- ✅ Chess game logic with chess.js library
- ✅ Real-time move synchronization
- ✅ Player role assignment (white/black/spectator)
- ✅ Basic React frontend structure
- ✅ Drag-and-drop chess interface

## Next Steps

The following features will be implemented in subsequent tasks:

- [ ] MongoDB integration and user models
- [ ] User authentication system
- [ ] Rating system with ELO calculations
- [ ] Timer functionality
- [ ] Game controls (resignation, draw offers)
- [ ] User profiles and statistics
- [ ] Enhanced React components

## Contributing

This project follows a spec-driven development approach. See the `.kiro/specs/chess-game-enhancements/` directory for detailed requirements, design, and implementation tasks.

## License

MIT License