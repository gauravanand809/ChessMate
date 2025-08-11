import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import ChessGame from './chessgame';
import io from 'socket.io-client';

// Initialize chess game when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Make socket.io available globally for chessgame.js
  window.io = io;
  
  // Initialize chess game
  window.chessGame = new ChessGame();
  window.chessGame.initSocket();
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);