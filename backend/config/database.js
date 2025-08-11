const mongoose = require("mongoose");

/**
 * Database connection utility with error handling
 * Supports both development and production configurations
 */
class DatabaseConnection {
  constructor() {
    this.isConnected = false;
    this.connectionRetries = 0;
    this.maxRetries = 5;
    this.retryDelay = 5000; // 5 seconds
  }

  /**
   * Connect to MongoDB with retry logic and error handling
   */
  async connect() {
    try {
      const mongoUri =
        process.env.MONGODB_URI || "mongodb://localhost:27017/chessgame";

      // Connection options for development and production
      const options = {
        maxPoolSize: 10, // Maintain up to 10 socket connections
        serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
        socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
      };

      // Production-specific options
      if (process.env.NODE_ENV === "production") {
        options.maxPoolSize = 20;
        options.serverSelectionTimeoutMS = 10000;
      }

      // Set mongoose-specific options
      mongoose.set("bufferCommands", false);

      console.log(
        `Attempting to connect to MongoDB: ${mongoUri.replace(
          /\/\/.*@/,
          "//***:***@"
        )}`
      );

      await mongoose.connect(mongoUri, options);

      this.isConnected = true;
      this.connectionRetries = 0;
      console.log("✅ MongoDB connected successfully");

      return true;
    } catch (error) {
      console.error("❌ MongoDB connection error:", error.message);

      if (this.connectionRetries < this.maxRetries) {
        this.connectionRetries++;
        console.log(
          `🔄 Retrying connection in ${
            this.retryDelay / 1000
          } seconds... (Attempt ${this.connectionRetries}/${this.maxRetries})`
        );

        await new Promise((resolve) => setTimeout(resolve, this.retryDelay));
        return this.connect();
      } else {
        console.error("💥 Max connection retries reached. Exiting...");
        process.exit(1);
      }
    }
  }

  /**
   * Disconnect from MongoDB
   */
  async disconnect() {
    try {
      await mongoose.disconnect();
      this.isConnected = false;
      console.log("📤 MongoDB disconnected successfully");
    } catch (error) {
      console.error("❌ Error disconnecting from MongoDB:", error.message);
    }
  }

  /**
   * Get connection status
   */
  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name,
    };
  }
}

// Event listeners for connection monitoring
mongoose.connection.on("connected", () => {
  console.log("🔗 Mongoose connected to MongoDB");
});

mongoose.connection.on("error", (error) => {
  console.error("❌ Mongoose connection error:", error);
});

mongoose.connection.on("disconnected", () => {
  console.log("📤 Mongoose disconnected from MongoDB");
});

// Graceful shutdown handling
process.on("SIGINT", async () => {
  try {
    await mongoose.connection.close();
    console.log("🛑 MongoDB connection closed through app termination");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error during graceful shutdown:", error);
    process.exit(1);
  }
});

// Create and export singleton instance
const dbConnection = new DatabaseConnection();

module.exports = dbConnection;
