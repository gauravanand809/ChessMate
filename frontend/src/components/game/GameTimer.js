import React, { useState, useEffect, useCallback } from 'react';
import './GameTimer.css';

const GameTimer = ({ 
  timeRemaining, 
  isActive, 
  player, 
  playerColor,
  socket 
}) => {
  const [displayTime, setDisplayTime] = useState(timeRemaining);
  const [isLowTime, setIsLowTime] = useState(false);

  // Update display time when prop changes
  useEffect(() => {
    setDisplayTime(timeRemaining);
  }, [timeRemaining]);

  // Handle real-time countdown
  useEffect(() => {
    let interval = null;
    
    if (isActive && displayTime > 0) {
      interval = setInterval(() => {
        setDisplayTime(prevTime => {
          const newTime = Math.max(0, prevTime - 1000);
          
          // Check for low time warning (less than 30 seconds)
          setIsLowTime(newTime <= 30000 && newTime > 0);
          
          return newTime;
        });
      }, 1000);
    }
    
    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [isActive, displayTime]);

  // Listen for timer updates from Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleTimerUpdate = (timerData) => {
      if (timerData.player === player) {
        setDisplayTime(timerData.timeRemaining);
      }
    };

    const handleTimeExpired = (data) => {
      if (data.player === player) {
        setDisplayTime(0);
      }
    };

    socket.on('timerUpdate', handleTimerUpdate);
    socket.on('timeExpired', handleTimeExpired);

    return () => {
      socket.off('timerUpdate', handleTimerUpdate);
      socket.off('timeExpired', handleTimeExpired);
    };
  }, [socket, player]);

  // Format time to MM:SS
  const formatTime = useCallback((milliseconds) => {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, []);

  // Get timer class names based on state
  const getTimerClassName = useCallback(() => {
    let className = 'game-timer';
    
    if (isActive) {
      className += ' active';
    }
    
    if (isLowTime) {
      className += ' low-time';
    }
    
    if (displayTime === 0) {
      className += ' expired';
    }
    
    if (playerColor) {
      className += ` ${playerColor}`;
    }
    
    return className;
  }, [isActive, isLowTime, displayTime, playerColor]);

  return (
    <div className={getTimerClassName()}>
      <div className="timer-label">
        {player === 'white' ? 'White' : 'Black'}
      </div>
      <div className="timer-display">
        {formatTime(displayTime)}
      </div>
      {isActive && (
        <div className="timer-indicator">
          <div className="pulse-dot"></div>
        </div>
      )}
      {displayTime === 0 && (
        <div className="timer-expired">
          TIME UP!
        </div>
      )}
    </div>
  );
};

export default GameTimer;