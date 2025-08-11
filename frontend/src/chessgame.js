// Chess game client-side logic
// This will be converted to React components in later tasks

class ChessGame {
  constructor() {
    this.socket = null;
    this.playerRole = null;
    this.playerColor = null;
    this.gameState = {
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'w',
      gameOver: false,
      pgn: ''
    };
    this.draggedPiece = null;
    this.draggedFrom = null;
  }

  // Initialize socket connection
  initSocket() {
    // This will be imported from socket.io-client in React components
    if (typeof window !== 'undefined' && window.io) {
      this.socket = window.io();
      this.setupSocketListeners();
    }
  }

  // Set up socket event listeners
  setupSocketListeners() {
    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.socket.emit('joinGame');
    });

    this.socket.on('playerRole', (data) => {
      this.playerRole = data.role;
      this.playerColor = data.color;
      console.log(`Assigned role: ${this.playerRole}, color: ${this.playerColor}`);
      this.updatePlayerInfo();
    });

    this.socket.on('gameState', (state) => {
      this.gameState = state;
      this.renderBoard();
      this.updateGameInfo();
      
      // Update time control display if available
      if (state.timeControl) {
        const timeControlDisplay = document.getElementById('current-time-control');
        if (timeControlDisplay) {
          const displayText = state.timeControl === '10min' ? '10 minutes' : '5 minutes';
          timeControlDisplay.textContent = `Time Control: ${displayText}`;
        }
      }
    });

    this.socket.on('move', (data) => {
      this.gameState.fen = data.fen;
      this.gameState.turn = data.turn;
      this.gameState.gameOver = data.gameOver;
      this.gameState.pgn = data.pgn;
      this.renderBoard();
      this.updateGameInfo();
    });

    this.socket.on('newGameStarted', (state) => {
      this.gameState = state;
      this.renderBoard();
      this.updateGameInfo();
      
      // Update time control display
      if (state.timeControl) {
        const timeControlDisplay = document.getElementById('current-time-control');
        if (timeControlDisplay) {
          const displayText = state.timeControl === '10min' ? '10 minutes' : '5 minutes';
          timeControlDisplay.textContent = `Time Control: ${displayText}`;
        }
      }
      
      console.log('New game started with time control:', state.timeControl);
    });

    this.socket.on('gameOver', (data) => {
      this.gameState.gameOver = true;
      this.showGameOverMessage(data.result, data.reason);
    });

    this.socket.on('moveError', (data) => {
      console.error('Move error:', data.error);
      this.showError(data.error);
    });

    this.socket.on('playerDisconnected', (data) => {
      console.log(`Player ${data.player} disconnected`);
      this.showMessage(`${data.player} player disconnected`);
    });
  }

  // Render the chess board
  renderBoard() {
    const board = document.getElementById('chess-board');
    if (!board) return;

    board.innerHTML = '';
    
    // Parse FEN to get piece positions
    const fenParts = this.gameState.fen.split(' ');
    const position = fenParts[0];
    const rows = position.split('/');
    
    // Determine board orientation (white on bottom for white player, black on bottom for black player)
    const isFlipped = this.playerColor === 'black';
    
    for (let rank = 0; rank < 8; rank++) {
      const row = isFlipped ? rows[rank] : rows[7 - rank];
      const actualRank = isFlipped ? 8 - rank : rank + 1;
      
      for (let file = 0; file < 8; file++) {
        const actualFile = isFlipped ? 7 - file : file;
        const square = document.createElement('div');
        const squareName = String.fromCharCode(97 + actualFile) + actualRank;
        
        square.className = `square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`;
        square.dataset.square = squareName;
        
        // Add piece if present
        const piece = this.getPieceAt(row, file);
        if (piece) {
          const pieceElement = document.createElement('div');
          pieceElement.className = 'piece';
          pieceElement.textContent = this.getPieceUnicode(piece);
          pieceElement.draggable = this.canMovePiece(piece);
          
          if (pieceElement.draggable) {
            pieceElement.addEventListener('dragstart', (e) => this.handleDragStart(e, squareName));
            pieceElement.addEventListener('dragend', (e) => this.handleDragEnd(e));
          }
          
          square.appendChild(pieceElement);
        }
        
        // Add drop event listeners
        square.addEventListener('dragover', (e) => e.preventDefault());
        square.addEventListener('drop', (e) => this.handleDrop(e, squareName));
        
        board.appendChild(square);
      }
    }
  }

  // Get piece at specific position in FEN row
  getPieceAt(row, file) {
    let currentFile = 0;
    for (let char of row) {
      if (char >= '1' && char <= '8') {
        currentFile += parseInt(char);
      } else {
        if (currentFile === file) {
          return char;
        }
        currentFile++;
      }
    }
    return null;
  }

  // Convert piece character to Unicode symbol
  getPieceUnicode(piece) {
    const pieces = {
      'K': '♔', 'Q': '♕', 'R': '♖', 'B': '♗', 'N': '♘', 'P': '♙',
      'k': '♚', 'q': '♛', 'r': '♜', 'b': '♝', 'n': '♞', 'p': '♟'
    };
    return pieces[piece] || '';
  }

  // Check if player can move this piece
  canMovePiece(piece) {
    if (this.gameState.gameOver) return false;
    if (this.playerRole === 'spectator') return false;
    
    const isWhitePiece = piece === piece.toUpperCase();
    const isPlayerTurn = (this.playerColor === 'white' && this.gameState.turn === 'w') ||
                        (this.playerColor === 'black' && this.gameState.turn === 'b');
    const isPlayerPiece = (this.playerColor === 'white' && isWhitePiece) ||
                         (this.playerColor === 'black' && !isWhitePiece);
    
    return isPlayerTurn && isPlayerPiece;
  }

  // Handle drag start
  handleDragStart(e, square) {
    this.draggedFrom = square;
    this.draggedPiece = e.target;
    e.target.style.opacity = '0.5';
  }

  // Handle drag end
  handleDragEnd(e) {
    e.target.style.opacity = '1';
  }

  // Handle drop
  handleDrop(e, square) {
    e.preventDefault();
    
    if (this.draggedFrom && this.draggedFrom !== square) {
      this.handleMove(this.draggedFrom, square);
    }
    
    this.draggedFrom = null;
    this.draggedPiece = null;
  }

  // Handle move
  handleMove(from, to) {
    if (this.socket) {
      this.socket.emit('move', { from, to });
    }
  }

  // Start new game
  newGame(timeControl = '5min') {
    if (this.socket) {
      this.socket.emit('newGame', { timeControl });
      
      // Update the displayed time control
      const timeControlDisplay = document.getElementById('current-time-control');
      if (timeControlDisplay) {
        const displayText = timeControl === '10min' ? '10 minutes' : '5 minutes';
        timeControlDisplay.textContent = `Time Control: ${displayText}`;
      }
    }
  }

  // Update player info display
  updatePlayerInfo() {
    const playerInfo = document.getElementById('player-info');
    if (playerInfo) {
      playerInfo.textContent = `Role: ${this.playerRole}, Color: ${this.playerColor || 'None'}`;
    }
  }

  // Update game info display
  updateGameInfo() {
    const gameInfo = document.getElementById('game-info');
    if (gameInfo) {
      const currentPlayer = this.gameState.turn === 'w' ? 'White' : 'Black';
      gameInfo.textContent = `Current turn: ${currentPlayer}`;
    }
  }

  // Show game over message
  showGameOverMessage(result, reason) {
    const message = result === 'draw' ? 
      `Game ended in a draw (${reason})` : 
      `${result.charAt(0).toUpperCase() + result.slice(1)} wins by ${reason}`;
    
    this.showMessage(message);
  }

  // Show error message
  showError(message) {
    console.error(message);
    // This will be enhanced with proper UI notifications in React components
  }

  // Show general message
  showMessage(message) {
    console.log(message);
    // This will be enhanced with proper UI notifications in React components
    const messagesDiv = document.getElementById('messages');
    if (messagesDiv) {
      messagesDiv.textContent = message;
    }
  }
}

// Initialize the chess game when the page loads
let chessGame;
document.addEventListener('DOMContentLoaded', () => {
  chessGame = new ChessGame();
  chessGame.initSocket();
  
  // Make it globally available for the new game button
  window.chessGame = chessGame;
});