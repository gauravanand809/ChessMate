import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import './UserProfile.css';

const UserProfile = ({ userId }) => {
  const { user: currentUser, token } = useAuth();
  const [user, setUser] = useState(null);
  const [gameHistory, setGameHistory] = useState([]);
  const [ratingHistory, setRatingHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ email: '' });
  const [gameHistoryPage, setGameHistoryPage] = useState(1);
  const [gameHistoryPagination, setGameHistoryPagination] = useState(null);
  const [showRatingHistory, setShowRatingHistory] = useState(false);

  // Determine if viewing own profile or another user's profile
  const isOwnProfile = !userId || (currentUser && userId === currentUser.id);
  const profileUserId = userId || (currentUser ? currentUser.id : null);

  useEffect(() => {
    if (profileUserId) {
      fetchUserProfile();
      fetchGameHistory();
      if (showRatingHistory) {
        fetchRatingHistory();
      }
    }
  }, [profileUserId, gameHistoryPage, showRatingHistory]);

  const fetchUserProfile = async () => {
    try {
      setLoading(true);
      setError(null);

      let response;
      if (isOwnProfile) {
        // Fetch own profile with private information
        response = await fetch('/api/auth/profile', {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
      } else {
        // Fetch public profile
        response = await fetch(`/api/users/${profileUserId}`);
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch profile: ${response.status}`);
      }

      const data = await response.json();
      setUser(data.user);
      setEditForm({ email: data.user.email || '' });

    } catch (err) {
      console.error('Error fetching user profile:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchGameHistory = async () => {
    try {
      const response = await fetch(`/api/users/${profileUserId}/games?page=${gameHistoryPage}&limit=5`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch game history: ${response.status}`);
      }

      const data = await response.json();
      setGameHistory(data.games);
      setGameHistoryPagination(data.pagination);

    } catch (err) {
      console.error('Error fetching game history:', err);
      // Don't set error for game history failure, just log it
    }
  };

  const fetchRatingHistory = async () => {
    try {
      const response = await fetch(`/api/users/${profileUserId}/rating-history?limit=50`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch rating history: ${response.status}`);
      }

      const data = await response.json();
      setRatingHistory(data.ratingHistory);

    } catch (err) {
      console.error('Error fetching rating history:', err);
      // Don't set error for rating history failure, just log it
    }
  };

  const handleEditProfile = async (e) => {
    e.preventDefault();
    
    try {
      setError(null);
      
      const response = await fetch('/api/users/profile', {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editForm)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update profile');
      }

      const data = await response.json();
      setUser(data.user);
      setIsEditing(false);

    } catch (err) {
      console.error('Error updating profile:', err);
      setError(err.message);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getGameResult = (game, userId) => {
    if (game.result === 'draw') return 'Draw';
    
    const isWhite = game.players.white.userId === userId;
    const isWinner = (isWhite && game.result === 'white') || (!isWhite && game.result === 'black');
    
    return isWinner ? 'Win' : 'Loss';
  };

  const getGameResultClass = (result) => {
    switch (result) {
      case 'Win': return 'result-win';
      case 'Loss': return 'result-loss';
      case 'Draw': return 'result-draw';
      default: return '';
    }
  };

  const calculateWinRate = (stats) => {
    if (stats.gamesPlayed === 0) return 0;
    return ((stats.wins / stats.gamesPlayed) * 100).toFixed(1);
  };

  if (loading) {
    return <div className="user-profile loading">Loading profile...</div>;
  }

  if (error) {
    return <div className="user-profile error">Error: {error}</div>;
  }

  if (!user) {
    return <div className="user-profile error">User not found</div>;
  }

  return (
    <div className="user-profile">
      <div className="profile-header">
        <div className="profile-info">
          <h1 className="username">{user.username}</h1>
          <div className="rating">
            <span className="rating-label">Rating:</span>
            <span className="rating-value">{user.rating}</span>
          </div>
          <div className="member-since">
            Member since {formatDate(user.createdAt)}
          </div>
          {user.lastActive && (
            <div className="last-active">
              Last active: {formatDate(user.lastActive)}
            </div>
          )}
        </div>

        {isOwnProfile && (
          <div className="profile-actions">
            {!isEditing ? (
              <button 
                className="edit-profile-btn"
                onClick={() => setIsEditing(true)}
              >
                Edit Profile
              </button>
            ) : (
              <button 
                className="cancel-edit-btn"
                onClick={() => {
                  setIsEditing(false);
                  setEditForm({ email: user.email || '' });
                  setError(null);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </div>

      {isEditing && (
        <div className="edit-profile-form">
          <h3>Edit Profile</h3>
          <form onSubmit={handleEditProfile}>
            <div className="form-group">
              <label htmlFor="email">Email:</label>
              <input
                type="email"
                id="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
              />
            </div>
            <div className="form-actions">
              <button type="submit" className="save-btn">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      <div className="profile-stats">
        <h2>Statistics</h2>
        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-label">Games Played</span>
            <span className="stat-value">{user.stats.gamesPlayed}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Wins</span>
            <span className="stat-value wins">{user.stats.wins}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Losses</span>
            <span className="stat-value losses">{user.stats.losses}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Draws</span>
            <span className="stat-value draws">{user.stats.draws}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Win Rate</span>
            <span className="stat-value">{calculateWinRate(user.stats)}%</span>
          </div>
        </div>
      </div>

      <div className="rating-history-section">
        <div className="rating-history-header">
          <h2>Rating History</h2>
          <button 
            className="toggle-rating-history-btn"
            onClick={() => setShowRatingHistory(!showRatingHistory)}
          >
            {showRatingHistory ? 'Hide' : 'Show'} Rating History
          </button>
        </div>
        
        {showRatingHistory && (
          <div className="rating-history">
            {ratingHistory.length === 0 ? (
              <p className="no-rating-history">No rating history available yet.</p>
            ) : (
              <div className="rating-history-list">
                {ratingHistory.slice().reverse().slice(0, 20).map((entry, index) => (
                  <div key={index} className="rating-history-item">
                    <div className="rating-history-info">
                      <span className="rating-value">{entry.rating}</span>
                      <span className="rating-date">{formatDate(entry.date)}</span>
                    </div>
                    {entry.change !== undefined && (
                      <div className={`rating-change ${entry.change >= 0 ? 'positive' : 'negative'}`}>
                        {entry.change >= 0 ? '+' : ''}{entry.change}
                      </div>
                    )}
                  </div>
                ))}
                {ratingHistory.length > 20 && (
                  <div className="rating-history-note">
                    Showing last 20 rating changes
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="game-history">
        <h2>Recent Games</h2>
        {gameHistory.length === 0 ? (
          <p className="no-games">No games played yet.</p>
        ) : (
          <>
            <div className="games-list">
              {gameHistory.map((game) => {
                const result = getGameResult(game, profileUserId);
                const opponent = game.players.white.userId === profileUserId 
                  ? game.players.black 
                  : game.players.white;
                const userColor = game.players.white.userId === profileUserId ? 'White' : 'Black';

                return (
                  <div key={game._id} className="game-item">
                    <div className="game-info">
                      <div className="opponent">
                        vs {opponent.username} ({opponent.rating})
                      </div>
                      <div className="game-details">
                        <span className="color">Playing as {userColor}</span>
                        <span className="end-reason">{game.endReason}</span>
                        <span className="date">{formatDate(game.endTime)}</span>
                      </div>
                    </div>
                    <div className={`game-result ${getGameResultClass(result)}`}>
                      {result}
                    </div>
                  </div>
                );
              })}
            </div>

            {gameHistoryPagination && gameHistoryPagination.totalPages > 1 && (
              <div className="pagination">
                <button
                  className="pagination-btn"
                  disabled={!gameHistoryPagination.hasPrevPage}
                  onClick={() => setGameHistoryPage(gameHistoryPage - 1)}
                >
                  Previous
                </button>
                <span className="pagination-info">
                  Page {gameHistoryPagination.currentPage} of {gameHistoryPagination.totalPages}
                </span>
                <button
                  className="pagination-btn"
                  disabled={!gameHistoryPagination.hasNextPage}
                  onClick={() => setGameHistoryPage(gameHistoryPage + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default UserProfile;