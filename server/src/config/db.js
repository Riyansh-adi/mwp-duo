const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // Attempting to connect to MongoDB
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/syncwatch');
    console.log(`MongoDB Connected Successfully: ${conn.connection.host}`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    console.warn('Server will continue running to prevent crashes, but DB features may fail.');
    // Removed process.exit(1) to prevent server from crashing if DB fails
  }
};

module.exports = connectDB;
