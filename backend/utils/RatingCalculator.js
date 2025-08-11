/**
 * RatingCalculator - Implements ELO rating system for chess games
 * 
 * ELO Rating System:
 * - New rating = Old rating + K-factor * (Actual score - Expected score)
 * - Expected score is calculated based on rating difference between players
 * - K-factor varies based on player experience (new vs established players)
 */
class RatingCalculator {
  /**
   * K-factor constants based on player experience
   */
  static K_FACTOR_NEW = 32;      // For players with < 30 games
  static K_FACTOR_ESTABLISHED = 16; // For players with >= 30 games
  static MIN_RATING = 100;
  static MAX_RATING = 3000;
  static NEW_PLAYER_GAME_THRESHOLD = 30;

  /**
   * Calculate expected score for a player based on rating difference
   * Formula: 1 / (1 + 10^((opponent_rating - player_rating) / 400))
   * 
   * @param {number} playerRating - Current rating of the player
   * @param {number} opponentRating - Current rating of the opponent
   * @returns {number} Expected score (0 to 1)
   */
  static getExpectedScore(playerRating, opponentRating) {
    const ratingDifference = opponentRating - playerRating;
    return 1 / (1 + Math.pow(10, ratingDifference / 400));
  }

  /**
   * Get K-factor based on player's game count
   * 
   * @param {number} gamesPlayed - Total games played by the player
   * @returns {number} K-factor value
   */
  static getKFactor(gamesPlayed) {
    return gamesPlayed < this.NEW_PLAYER_GAME_THRESHOLD 
      ? this.K_FACTOR_NEW 
      : this.K_FACTOR_ESTABLISHED;
  }

  /**
   * Calculate new rating for a player after a game
   * 
   * @param {number} currentRating - Player's current rating
   * @param {number} opponentRating - Opponent's current rating
   * @param {number} actualScore - Actual game result (1 = win, 0.5 = draw, 0 = loss)
   * @param {number} gamesPlayed - Total games played by the player
   * @returns {number} New rating (clamped between MIN_RATING and MAX_RATING)
   */
  static calculateNewRating(currentRating, opponentRating, actualScore, gamesPlayed) {
    const expectedScore = this.getExpectedScore(currentRating, opponentRating);
    const kFactor = this.getKFactor(gamesPlayed);
    
    const ratingChange = kFactor * (actualScore - expectedScore);
    const newRating = currentRating + ratingChange;
    
    // Clamp rating between min and max values
    return Math.max(this.MIN_RATING, Math.min(this.MAX_RATING, Math.round(newRating)));
  }

  /**
   * Calculate new ratings for both players after a game
   * 
   * @param {Object} whitePlayer - White player data
   * @param {number} whitePlayer.rating - Current rating
   * @param {number} whitePlayer.gamesPlayed - Total games played
   * @param {Object} blackPlayer - Black player data  
   * @param {number} blackPlayer.rating - Current rating
   * @param {number} blackPlayer.gamesPlayed - Total games played
   * @param {string} result - Game result ('white', 'black', 'draw')
   * @returns {Object} New ratings and rating changes for both players
   */
  static calculateNewRatings(whitePlayer, blackPlayer, result) {
    let whiteScore, blackScore;
    
    // Convert result to scores
    switch (result) {
      case 'white':
        whiteScore = 1;
        blackScore = 0;
        break;
      case 'black':
        whiteScore = 0;
        blackScore = 1;
        break;
      case 'draw':
        whiteScore = 0.5;
        blackScore = 0.5;
        break;
      default:
        throw new Error(`Invalid game result: ${result}`);
    }

    // Calculate new ratings
    const newWhiteRating = this.calculateNewRating(
      whitePlayer.rating, 
      blackPlayer.rating, 
      whiteScore, 
      whitePlayer.gamesPlayed
    );
    
    const newBlackRating = this.calculateNewRating(
      blackPlayer.rating, 
      whitePlayer.rating, 
      blackScore, 
      blackPlayer.gamesPlayed
    );

    // Calculate rating changes
    const whiteRatingChange = newWhiteRating - whitePlayer.rating;
    const blackRatingChange = newBlackRating - blackPlayer.rating;

    return {
      white: {
        oldRating: whitePlayer.rating,
        newRating: newWhiteRating,
        ratingChange: whiteRatingChange
      },
      black: {
        oldRating: blackPlayer.rating,
        newRating: newBlackRating,
        ratingChange: blackRatingChange
      }
    };
  }

  /**
   * Validate rating value
   * 
   * @param {number} rating - Rating to validate
   * @returns {boolean} True if rating is valid
   */
  static isValidRating(rating) {
    return typeof rating === 'number' && 
           rating >= this.MIN_RATING && 
           rating <= this.MAX_RATING;
  }
}

module.exports = RatingCalculator;