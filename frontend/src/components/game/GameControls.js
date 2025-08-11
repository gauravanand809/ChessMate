import React, { useState, useEffect, useCallback } from 'react';
import './GameControls.css';

const GameControls = ({ 
  gameState, 
  playerRole, 
  playerColor,
  onNewGame, 
  onDrawOffer, 
  onResign,
  socket 
}) => {
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [drawOfferPending, setDrawOfferPending] = useState(false);
  const [drawOfferFrom, setDrawOfferFrom] = useState(null);
  const [gameOverData, setGameOverData] = useState(null);

  // Listen for Socket.IO events
  useEffect(() => {
    if (!socket) return;

    const handleGameOver = (data) => {
      setGameOverData(data);
      setDrawOfferPending(false);
      setDrawOfferFrom(null);
      setShowResignConfirm(false);
    };

    const handleNewGameStarted = (state) => {
      setGameOverData(null);
      setDrawOfferPending(false);
      setDrawOfferFrom(null);
      setShowResignConfirm(false);
    };

    const handleDrawOffer = (data) => {
      if (data.from !== playerColor) {
        setDrawOfferFrom(data.from);
      } else {
        setDrawOfferPending(true);
      }
    };

    const handleDrawResponse = (data) => {
      setDrawOfferPending(false);
      setDrawOfferFrom(null);
      
      if (data.accepted) {
        // Game will end, handled by gameOver event
      }
    };

    socket.on('gameOver', handleGameOver);
    socket.on('newGameStarted', handleNewGameStarted);
    socket.on('drawOffer', handleDrawOffer);
    socket.on('drawResponse', handleDrawResponse);

    return () => {
      socket.off('gameOver', handleGameOver);
      socket.off('newGameStarted', handleNewGameStarted);
      socket.off('drawOffer', handleDrawOffer);
      socket.off('drawResponse', handleDrawResponse);
    };
  }, [socket, playerColor]);

  // Handle new game button click
  const handleNewGame = useCallback(() => {
    if (onNewGame) {
      onNewGame();
    }
  }, [onNewGame]);

  // Handle draw offer
  const handleDrawOffer = useCallback(() => {
    if (onDrawOffer && !drawOfferPending && !drawOfferFrom) {
      onDrawOffer();
      setDrawOfferPending(true);
    }
  }, [onDrawOffer, drawOfferPending, drawOfferFrom]);

  // Handle draw response
  const handleDrawResponse = useCallback((accepted) => {
    if (socket && drawOfferFrom) {
      socket.emit('drawResponse', { accepted });
      setDrawOfferFrom(null);
    }
  }, [socket, drawOfferFrom]);

  // Handle resignation
  const handleResign = useCallback(() => {
    if (onResign) {
      onResign();
      setShowResignConfirm(false);
    }
  }, [onResign]);

  // Check if player can perform actions
  const canPerformActions = useCallback(() => {
    return playerRole !== 'spectator' && 
           gameState && 
           !gameState.gameOver && 
           gameState.status !== 'waiting';
  }, [playerRole, gameState]);

  // Format game over message
  const formatGameOverMessage = useCallback((result, reason) => {
    if (result === 'draw') {
      return `Game ended in a draw (${reason})`;
    }
    return `${result.charAt(0).toUpperCase() + result.slice(1)} wins by ${reason}`;
  }, []);

  return (
    <div className="game-controls">
      {/* New Game Button */}
      <button 
        className="control-button new-game-button"
        onClick={handleNewGame}
        disabled={gameState && !gameState.gameOver && gameState.status !== 'waiting'}
      >
        New Game
      </button>

      {/* Game Action Buttons - only show for active players */}
      {canPerformActions() && (
        <div className="action-buttons">
          {/* Draw Offer Button */}
          <button 
            className={`control-button draw-button ${drawOfferPending ? 'pending' : ''}`}
            onClick={handleDrawOffer}
            disabled={drawOfferPending || drawOfferFrom}
          >
            {drawOfferPending ? 'Draw Offered' : 'Offer Draw'}
          </button>

          {/* Resignation Button */}
          <button 
            className="control-button resign-button"
            onClick={() => setShowResignConfirm(true)}
          >
            Resign
          </button>
        </div>
      )}

      {/* Draw Offer Response */}
      {drawOfferFrom && (
        <div className="draw-offer-response">
          <p>
            {drawOfferFrom === 'white' ? 'White' : 'Black'} offers a draw
          </p>
          <div className="response-buttons">
            <button 
              className="control-button accept-button"
              onClick={() => handleDrawResponse(true)}
            >
              Accept
            </button>
            <button 
              className="control-button decline-button"
              onClick={() => handleDrawResponse(false)}
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Resignation Confirmation Dialog */}
      {showResignConfirm && (
        <div className="confirmation-dialog">
          <div className="dialog-content">
            <p>Are you sure you want to resign?</p>
            <div className="dialog-buttons">
              <button 
                className="control-button confirm-button"
                onClick={handleResign}
              >
                Yes, Resign
              </button>
              <button 
                className="control-button cancel-button"
                onClick={() => setShowResignConfirm(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Message */}
      {gameOverData && (
        <div className="game-over-message">
          <h3>Game Over</h3>
          <p>{formatGameOverMessage(gameOverData.result, gameOverData.reason)}</p>
        </div>
      )}

      {/* Player Role Info */}
      <div className="player-info">
        <span>Role: {playerRole}</span>
        {playerColor && <span>, Color: {playerColor}</span>}
      </div>

      {/* Game Status Info */}
      {gameState && (
        <div className="game-info">
          {gameState.gameOver ? (
            <span>Game Over</span>
          ) : gameState.status === 'waiting' ? (
            <span>Waiting for players...</span>
          ) : (
            <span>
              Current turn: {gameState.turn === 'w' ? 'White' : 'Black'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default GameControls;