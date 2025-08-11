import React from "react";
import "./App.css";

// Basic App component - will be enhanced with authentication and routing in later tasks
function App() {
  return (
    <div className="App">
      <header className="App-header">
        <h1>Chess Game</h1>
        <p>MERN Stack Chess Application</p>
      </header>

      <main>
        <div id="player-info"></div>
        <div id="game-info"></div>

        <div id="chess-board" className="chess-board">
          {/* Chess board will be rendered here by chessgame.js */}
        </div>

        <div className="game-controls">
          <div className="time-control-selection">
            <label>Time Control:</label>
            <div className="time-control-options">
              <label>
                <input
                  type="radio"
                  name="timeControl"
                  value="5min"
                  defaultChecked
                />
                5 minutes
              </label>
              <label>
                <input
                  type="radio"
                  name="timeControl"
                  value="10min"
                />
                10 minutes
              </label>
            </div>
          </div>
          
          <button
            id="new-game-button"
            onClick={() => {
              const selectedTimeControl = document.querySelector('input[name="timeControl"]:checked')?.value || '5min';
              window.chessGame?.newGame(selectedTimeControl);
            }}
          >
            New Game
          </button>
          
          <div id="current-time-control" className="current-time-control">
            Time Control: 5 minutes
          </div>
        </div>

        <div id="messages"></div>
      </main>
    </div>
  );
}

export default App;
