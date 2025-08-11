const RatingCalculator = require('../RatingCalculator');

describe('RatingCalculator', () => {
  describe('getExpectedScore', () => {
    test('should return 0.5 for equal ratings', () => {
      const expectedScore = RatingCalculator.getExpectedScore(1200, 1200);
      expect(expectedScore).toBeCloseTo(0.5, 3);
    });

    test('should return higher expected score for higher rated player', () => {
      const expectedScore = RatingCalculator.getExpectedScore(1400, 1200);
      expect(expectedScore).toBeGreaterThan(0.5);
      expect(expectedScore).toBeCloseTo(0.76, 2);
    });

    test('should return lower expected score for lower rated player', () => {
      const expectedScore = RatingCalculator.getExpectedScore(1200, 1400);
      expect(expectedScore).toBeLessThan(0.5);
      expect(expectedScore).toBeCloseTo(0.24, 2);
    });

    test('should handle large rating differences', () => {
      const expectedScore = RatingCalculator.getExpectedScore(1000, 2000);
      expect(expectedScore).toBeCloseTo(0.003, 3);
    });
  });

  describe('getKFactor', () => {
    test('should return 32 for new players (< 30 games)', () => {
      expect(RatingCalculator.getKFactor(0)).toBe(32);
      expect(RatingCalculator.getKFactor(15)).toBe(32);
      expect(RatingCalculator.getKFactor(29)).toBe(32);
    });

    test('should return 16 for established players (>= 30 games)', () => {
      expect(RatingCalculator.getKFactor(30)).toBe(16);
      expect(RatingCalculator.getKFactor(50)).toBe(16);
      expect(RatingCalculator.getKFactor(100)).toBe(16);
    });
  });

  describe('calculateNewRating', () => {
    test('should increase rating for unexpected win', () => {
      // Lower rated player (1200) beats higher rated player (1400)
      const newRating = RatingCalculator.calculateNewRating(1200, 1400, 1, 10);
      expect(newRating).toBeGreaterThan(1200);
      expect(newRating).toBeCloseTo(1224, 0); // Approximately +24 points
    });

    test('should decrease rating for unexpected loss', () => {
      // Higher rated player (1400) loses to lower rated player (1200)
      const newRating = RatingCalculator.calculateNewRating(1400, 1200, 0, 10);
      expect(newRating).toBeLessThan(1400);
      expect(newRating).toBeCloseTo(1376, 0); // Approximately -24 points
    });

    test('should have smaller rating change for expected results', () => {
      // Higher rated player (1400) beats lower rated player (1200) - expected
      const newRating = RatingCalculator.calculateNewRating(1400, 1200, 1, 10);
      expect(newRating).toBeGreaterThan(1400);
      expect(newRating).toBeCloseTo(1408, 0); // Approximately +8 points
    });

    test('should handle draws correctly', () => {
      const newRating = RatingCalculator.calculateNewRating(1200, 1200, 0.5, 10);
      expect(newRating).toBe(1200); // No change for equal ratings and draw
    });

    test('should use different K-factors for new vs established players', () => {
      // New player (10 games) vs established player rating change
      const newPlayerRating = RatingCalculator.calculateNewRating(1200, 1400, 1, 10);
      const establishedPlayerRating = RatingCalculator.calculateNewRating(1200, 1400, 1, 50);
      
      expect(newPlayerRating).toBeGreaterThan(establishedPlayerRating);
    });

    test('should ensure ratings never go below minimum', () => {
      // Test that any rating calculation result is at least MIN_RATING
      const newRating = RatingCalculator.calculateNewRating(110, 1200, 0, 5);
      expect(newRating).toBeGreaterThanOrEqual(100);
    });

    test('should ensure ratings never go above maximum', () => {
      // Test that any rating calculation result is at most MAX_RATING
      const newRating = RatingCalculator.calculateNewRating(2990, 1200, 1, 5);
      expect(newRating).toBeLessThanOrEqual(3000);
    });
  });

  describe('calculateNewRatings', () => {
    const whitePlayer = { rating: 1200, gamesPlayed: 20 };
    const blackPlayer = { rating: 1400, gamesPlayed: 40 };

    test('should calculate ratings correctly for white win', () => {
      const result = RatingCalculator.calculateNewRatings(whitePlayer, blackPlayer, 'white');
      
      expect(result.white.oldRating).toBe(1200);
      expect(result.white.newRating).toBeGreaterThan(1200);
      expect(result.white.ratingChange).toBeGreaterThan(0);
      
      expect(result.black.oldRating).toBe(1400);
      expect(result.black.newRating).toBeLessThan(1400);
      expect(result.black.ratingChange).toBeLessThan(0);
    });

    test('should calculate ratings correctly for black win', () => {
      const result = RatingCalculator.calculateNewRatings(whitePlayer, blackPlayer, 'black');
      
      expect(result.white.oldRating).toBe(1200);
      expect(result.white.newRating).toBeLessThan(1200);
      expect(result.white.ratingChange).toBeLessThan(0);
      
      expect(result.black.oldRating).toBe(1400);
      expect(result.black.newRating).toBeGreaterThan(1400);
      expect(result.black.ratingChange).toBeGreaterThan(0);
    });

    test('should calculate ratings correctly for draw', () => {
      const result = RatingCalculator.calculateNewRatings(whitePlayer, blackPlayer, 'draw');
      
      // In a draw between unequal ratings, lower rated player gains points, higher loses points
      expect(result.white.newRating).toBeGreaterThan(1200);
      expect(result.white.ratingChange).toBeGreaterThan(0);
      
      expect(result.black.newRating).toBeLessThan(1400);
      expect(result.black.ratingChange).toBeLessThan(0);
    });

    test('should throw error for invalid result', () => {
      expect(() => {
        RatingCalculator.calculateNewRatings(whitePlayer, blackPlayer, 'invalid');
      }).toThrow('Invalid game result: invalid');
    });

    test('should preserve rating conservation (total rating change should be minimal)', () => {
      const result = RatingCalculator.calculateNewRatings(whitePlayer, blackPlayer, 'white');
      const totalRatingChange = result.white.ratingChange + result.black.ratingChange;
      
      // ELO system doesn't perfectly conserve ratings due to different K-factors
      // But the total change should be reasonable (within 15 points)
      expect(Math.abs(totalRatingChange)).toBeLessThanOrEqual(15);
    });
  });

  describe('isValidRating', () => {
    test('should return true for valid ratings', () => {
      expect(RatingCalculator.isValidRating(100)).toBe(true);
      expect(RatingCalculator.isValidRating(1200)).toBe(true);
      expect(RatingCalculator.isValidRating(3000)).toBe(true);
    });

    test('should return false for invalid ratings', () => {
      expect(RatingCalculator.isValidRating(99)).toBe(false);
      expect(RatingCalculator.isValidRating(3001)).toBe(false);
      expect(RatingCalculator.isValidRating('1200')).toBe(false);
      expect(RatingCalculator.isValidRating(null)).toBe(false);
      expect(RatingCalculator.isValidRating(undefined)).toBe(false);
    });
  });

  describe('ELO algorithm accuracy', () => {
    test('should match known ELO calculation examples', () => {
      // Known example: 1200 rated player beats 1400 rated player
      // Expected score for 1200: 0.24
      // With K=32: New rating = 1200 + 32 * (1 - 0.24) = 1200 + 24.32 ≈ 1224
      const result = RatingCalculator.calculateNewRating(1200, 1400, 1, 10);
      expect(result).toBeCloseTo(1224, 0);
    });

    test('should handle edge case of maximum rating difference', () => {
      const result = RatingCalculator.calculateNewRatings(
        { rating: 100, gamesPlayed: 0 },
        { rating: 3000, gamesPlayed: 100 },
        'white'
      );
      
      expect(result.white.newRating).toBeGreaterThan(100);
      expect(result.black.newRating).toBeLessThan(3000);
    });
  });
});