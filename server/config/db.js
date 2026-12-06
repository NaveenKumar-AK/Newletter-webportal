import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Establishes a MongoDB connection using Mongoose.
 * Throws an error if MONGO_URI is not configured.
 */
export async function connectDatabase(uri = env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not set. Configure it in server/.env before starting the database.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  return mongoose.connection;
}

/**
 * Gracefully closes the active MongoDB connection.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Returns non-sensitive connection readiness metadata for health diagnostics.
 */
export function getDatabaseStatus() {
  const state = mongoose.connection.readyState;
  return {
    configured: Boolean(env.MONGO_URI),
    state: READY_STATE_LABELS[state] ?? 'unknown',
    connected: state === 1,
  };
}
