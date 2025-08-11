/**
 * Models index file
 * Exports all database models for easy importing
 */

const User = require('./User');
const Game = require('./Game');

module.exports = {
  User,
  Game
};