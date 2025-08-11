import React, { useState, useEffect } from 'react';
import './Leaderboard.css';

const Leaderboard = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  useEffect(() => {
    fetchLeaderboard();
  }, [currentPage]);

  const fetchLeaderboard = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/users/leaderboard?page=${currentPage}&limit=20`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch leaderboard: ${response.status}`);
      }

      const data = await response.json();
      setUsers(data.users);
      setPagination(data.pagination);

    } catch (err) {
      console.error('Error fetching leaderboard:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      setCurrentPage(newPage);
    }
  };

  const getRankClass = (rank) => {
    if (rank === 1) return 'rank-gold';
    if (rank === 2) return 'rank-silver';
    if (rank === 3) return 'rank-bronze';
    return '';
  };

  const getRankIcon = (rank) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  const calculateWinRate = (stats) => {
    if (stats.gamesPlayed === 0) return '0.0';
    return ((stats.wins / stats.gamesPlayed) * 100).toFixed(1);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) {
    return <div className="leaderboard loading">Loading leaderboard...</div>;
  }

  if (error) {
    return (
      <div className="leaderboard error">
        <h2>Error Loading Leaderboard</h2>
        <p>{error}</p>
        <button onClick={fetchLeaderboard} className="retry-btn">
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="leaderboard">
      <div className="leaderboard-header">
        <h1>Leaderboard</h1>
        <p className="leaderboard-subtitle">
          Top chess players ranked by rating
        </p>
      </div>

      {users.length === 0 ? (
        <div className="no-players">
          <p>No players found with completed games.</p>
        </div>
      ) : (
        <>
          <div className="leaderboard-table">
            <div className="table-header">
              <div className="header-rank">Rank</div>
              <div className="header-player">Player</div>
              <div className="header-rating">Rating</div>
              <div className="header-games">Games</div>
              <div className="header-winrate">Win Rate</div>
              <div className="header-lastactive">Last Active</div>
            </div>

            <div className="table-body">
              {users.map((user) => (
                <div key={user._id} className={`player-row ${getRankClass(user.rank)}`}>
                  <div className="player-rank">
                    <span className="rank-icon">{getRankIcon(user.rank)}</span>
                  </div>
                  
                  <div className="player-info">
                    <div className="player-name">{user.username}</div>
                    <div className="player-stats-mobile">
                      {user.rating} • {user.stats.gamesPlayed} games • {calculateWinRate(user.stats)}% win rate
                    </div>
                  </div>
                  
                  <div className="player-rating">
                    <span className="rating-value">{user.rating}</span>
                  </div>
                  
                  <div className="player-games">
                    <div className="games-total">{user.stats.gamesPlayed}</div>
                    <div className="games-breakdown">
                      <span className="wins">{user.stats.wins}W</span>
                      <span className="losses">{user.stats.losses}L</span>
                      <span className="draws">{user.stats.draws}D</span>
                    </div>
                  </div>
                  
                  <div className="player-winrate">
                    <span className="winrate-value">{calculateWinRate(user.stats)}%</span>
                  </div>
                  
                  <div className="player-lastactive">
                    {user.lastActive ? formatDate(user.lastActive) : 'Never'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="pagination">
              <button
                className="pagination-btn"
                disabled={!pagination.hasPrevPage}
                onClick={() => handlePageChange(currentPage - 1)}
              >
                ← Previous
              </button>

              <div className="pagination-pages">
                {/* Show first page */}
                {currentPage > 3 && (
                  <>
                    <button
                      className="pagination-page"
                      onClick={() => handlePageChange(1)}
                    >
                      1
                    </button>
                    {currentPage > 4 && <span className="pagination-ellipsis">...</span>}
                  </>
                )}

                {/* Show pages around current page */}
                {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                  const pageNum = Math.max(1, Math.min(pagination.totalPages - 4, currentPage - 2)) + i;
                  if (pageNum <= pagination.totalPages) {
                    return (
                      <button
                        key={pageNum}
                        className={`pagination-page ${pageNum === currentPage ? 'active' : ''}`}
                        onClick={() => handlePageChange(pageNum)}
                      >
                        {pageNum}
                      </button>
                    );
                  }
                  return null;
                })}

                {/* Show last page */}
                {currentPage < pagination.totalPages - 2 && (
                  <>
                    {currentPage < pagination.totalPages - 3 && <span className="pagination-ellipsis">...</span>}
                    <button
                      className="pagination-page"
                      onClick={() => handlePageChange(pagination.totalPages)}
                    >
                      {pagination.totalPages}
                    </button>
                  </>
                )}
              </div>

              <button
                className="pagination-btn"
                disabled={!pagination.hasNextPage}
                onClick={() => handlePageChange(currentPage + 1)}
              >
                Next →
              </button>
            </div>
          )}

          <div className="leaderboard-info">
            <p>
              Showing {users.length} of {pagination?.totalUsers || 0} players
              {pagination && ` (Page ${pagination.currentPage} of ${pagination.totalPages})`}
            </p>
          </div>
        </>
      )}
    </div>
  );
};

export default Leaderboard;