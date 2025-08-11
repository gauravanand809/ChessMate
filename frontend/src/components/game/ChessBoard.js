import React, { useState, useEffect, useCallback } from 'react';
import './ChessBoard.css';

const ChessBoard = ({ 
  gameState, 
  playerColor, 
  playerRole, 
  onMove, 
  socket 
}) => {
  const [draggedFrom, setDraggedFrom] = useState(null);
  const [draggedPiece, setDraggedPiece] = useState(null);

  // Convert piece character to Unicode symbol
  const getPieceUnicode = useCallback((piece) => {
    const pieces = {
      'K': '♔', 'Q': '♕', 'R': '♖', 'B': '♗', 'N': '♘', 'P': '♙',
      'k': '♚', 'q': '♛', 'r': '♜', 'b': '♝', 'n': '♞', 'p': '♟'
    };
    return pieces[piece] || '';
  }, []);

  // Get piece at specific position in FEN row
  const getPieceAt = useCallback((row, file) => {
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
  }, []);

  // Check if player can move this piece
  const canMovePiece = useCallback((piece) => {
    if (gameState.gameOver) return false;
    if (playerRole === 'spectator') return false;
    
    const isWhitePiece = piece === piece.toUpperCase();
    const isPlayerTurn = (playerColor === 'white' && gameState.turn === 'w') ||
                        (playerColor === 'black' && gameState.turn === 'b');
    const isPlayerPiece = (playerColor === 'white' && isWhitePiece) ||
                         (playerColor === 'black' && !isWhitePiece);
    
    return isPlayerTurn && isPlayerPiece;
  }, [gameState.gameOver, gameState.turn, playerColor, playerRole]);

  // Handle drag start
  const handleDragStart = useCallback((e, square, piece) => {
    if (!canMovePiece(piece)) {
      e.preventDefault();
      return;
    }
    
    setDraggedFrom(square);
    setDraggedPiece(piece);
    e.target.style.opacity = '0.5';
    e.dataTransfer.effectAllowed = 'move';
  }, [canMovePiece]);

  // Handle drag end
  const handleDragEnd = useCallback((e) => {
    e.target.style.opacity = '1';
  }, []);

  // Handle drop
  const handleDrop = useCallback((e, square) => {
    e.preventDefault();
    
    if (draggedFrom && draggedFrom !== square) {
      onMove(draggedFrom, square);
    }
    
    setDraggedFrom(null);
    setDraggedPiece(null);
  }, [draggedFrom, onMove]);

  // Handle drag over
  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  // Render the chess board
  const renderBoard = useCallback(() => {
    if (!gameState.fen) return [];
    
    // Parse FEN to get piece positions
    const fenParts = gameState.fen.split(' ');
    const position = fenParts[0];
    const rows = position.split('/');
    
    // Determine board orientation (white on bottom for white player, black on bottom for black player)
    const isFlipped = playerColor === 'black';
    
    const squares = [];
    
    for (let rank = 0; rank < 8; rank++) {
      const row = isFlipped ? rows[rank] : rows[7 - rank];
      const actualRank = isFlipped ? 8 - rank : rank + 1;
      
      for (let file = 0; file < 8; file++) {
        const actualFile = isFlipped ? 7 - file : file;
        const squareName = String.fromCharCode(97 + actualFile) + actualRank;
        const squareKey = `${rank}-${file}`;
        
        // Add piece if present
        const piece = getPieceAt(row, file);
        
        squares.push(
          <div
            key={squareKey}
            className={`square ${(rank + file) % 2 === 0 ? 'light' : 'dark'}`}
            data-square={squareName}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, squareName)}
          >
            {piece && (
              <div
                className="piece"
                draggable={canMovePiece(piece)}
                onDragStart={(e) => handleDragStart(e, squareName, piece)}
                onDragEnd={handleDragEnd}
              >
                {getPieceUnicode(piece)}
              </div>
            )}
          </div>
        );
      }
    }
    
    return squares;
  }, [
    gameState.fen, 
    playerColor, 
    getPieceAt, 
    getPieceUnicode, 
    canMovePiece, 
    handleDragStart, 
    handleDragEnd, 
    handleDrop, 
    handleDragOver
  ]);

  return (
    <div className="chess-board-container">
      <div className="chess-board" id="chess-board">
        {renderBoard()}
      </div>
    </div>
  );
};

export default ChessBoard;