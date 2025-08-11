const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const usersRoutes = require('../routes/users');

// Create a simple test app
const app = express();
app.use(express.json());
app.use('/api/users', usersRoutes);

describe('Leaderboard API', () => {
  beforeAll(async () => {
    // Connect to test database
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/chess_test');
    }
  });

  beforeEach(async () => {
    // Clear users collection
    await User.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.connection.close();
  });

  describe('GET /api/users/leaderboard', () => {
    it('should return empty leaderboard when no users have played games', async () => {
      // Create users with no games played
      await User.create([
        {
          username: 'player1',
          email: 'player1@test.com',
          passwordHash: 'hashedpassword',
          rating: 1200,
          stats: { gamesPlayed: 0, wins: 0, losses: 0, draws: 0 }
        },
        {
          username: 'player2',
          email: 'player2@test.com',
          passwordHash: 'hashedpassword',
          rating: 1300,
          stats: { gamesPlayed: 0, wins: 0, losses: 0, draws: 0 }
        }
      ]);

      const response = await request(app)
        .get('/api/users/leaderboard')
        .expect(200);

      expect(response.body.message).toBe('Leaderboard retrieved successfully');
      expect(response.body.users).toHaveLength(0);
      expect(response.body.pagination.totalUsers).toBe(0);
    });

    it('should return leaderboard with users who have played games, sorted by rating', async () => {
      // Create users with games played
      await User.create([
        {
          username: 'player1',
          email: 'player1@test.com',
          passwordHash: 'hashedpassword',
          rating: 1400,
          stats: { gamesPlayed: 5, wins: 3, losses: 2, draws: 0 }
        },
        {
          username: 'player2',
          email: 'player2@test.com',
          passwordHash: 'hashedpassword',
          rating: 1600,
          stats: { gamesPlayed: 10, wins: 7, losses: 2, draws: 1 }
        },
        {
          username: 'player3',
          email: 'player3@test.com',
          passwordHash: 'hashedpassword',
          rating: 1200,
          stats: { gamesPlayed: 3, wins: 1, losses: 2, draws: 0 }
        }
      ]);

      const response = await request(app)
        .get('/api/users/leaderboard')
        .expect(200);

      expect(response.body.message).toBe('Leaderboard retrieved successfully');
      expect(response.body.users).toHaveLength(3);
      expect(response.body.pagination.totalUsers).toBe(3);

      // Check if sorted by rating (highest first)
      expect(response.body.users[0].username).toBe('player2');
      expect(response.body.users[0].rating).toBe(1600);
      expect(response.body.users[0].rank).toBe(1);

      expect(response.body.users[1].username).toBe('player1');
      expect(response.body.users[1].rating).toBe(1400);
      expect(response.body.users[1].rank).toBe(2);

      expect(response.body.users[2].username).toBe('player3');
      expect(response.body.users[2].rating).toBe(1200);
      expect(response.body.users[2].rank).toBe(3);

      // Check that sensitive information is not included
      expect(response.body.users[0].passwordHash).toBeUndefined();
      expect(response.body.users[0].email).toBeUndefined();
    });

    it('should support pagination', async () => {
      // Create 25 users with games played
      const users = [];
      for (let i = 1; i <= 25; i++) {
        users.push({
          username: `player${i}`,
          email: `player${i}@test.com`,
          passwordHash: 'hashedpassword',
          rating: 1200 + i * 10, // Ratings from 1210 to 1450
          stats: { gamesPlayed: 1, wins: 1, losses: 0, draws: 0 }
        });
      }
      await User.create(users);

      // Test first page
      const page1Response = await request(app)
        .get('/api/users/leaderboard?page=1&limit=10')
        .expect(200);

      expect(page1Response.body.users).toHaveLength(10);
      expect(page1Response.body.pagination.currentPage).toBe(1);
      expect(page1Response.body.pagination.totalPages).toBe(3);
      expect(page1Response.body.pagination.hasNextPage).toBe(true);
      expect(page1Response.body.pagination.hasPrevPage).toBe(false);

      // Check highest rated user is first
      expect(page1Response.body.users[0].rating).toBe(1450);
      expect(page1Response.body.users[0].rank).toBe(1);

      // Test second page
      const page2Response = await request(app)
        .get('/api/users/leaderboard?page=2&limit=10')
        .expect(200);

      expect(page2Response.body.users).toHaveLength(10);
      expect(page2Response.body.pagination.currentPage).toBe(2);
      expect(page2Response.body.pagination.hasNextPage).toBe(true);
      expect(page2Response.body.pagination.hasPrevPage).toBe(true);

      // Check rank continues from previous page
      expect(page2Response.body.users[0].rank).toBe(11);
    });

    it('should handle invalid page parameters gracefully', async () => {
      await User.create({
        username: 'player1',
        email: 'player1@test.com',
        passwordHash: 'hashedpassword',
        rating: 1400,
        stats: { gamesPlayed: 1, wins: 1, losses: 0, draws: 0 }
      });

      // Test invalid page number
      const response = await request(app)
        .get('/api/users/leaderboard?page=invalid&limit=abc')
        .expect(200);

      // Should default to page 1, limit 20
      expect(response.body.pagination.currentPage).toBe(1);
      expect(response.body.users).toHaveLength(1);
    });
  });
});