/**
 * Module 1: User Authentication Service (Student & Admin)
 */

const bcrypt = require('bcryptjs');
const DatabaseSingleton = require('../patterns/dbSingleton');
const { signToken } = require('../middleware/authMiddleware');
const HttpError = require('../utils/httpError');

const VALID_ROLES = ['student', 'admin'];

function getDb(dbOverride) {
  return dbOverride || DatabaseSingleton.getInstance().getConnection();
}

function registerUser({ name, email, password, role = 'student' }, dbOverride) {
  if (!name || !name.trim()) {
    throw new HttpError(400, 'Name is required.');
  }
  if (!email || !email.includes('@')) {
    throw new HttpError(400, 'A valid email address is required.');
  }
  if (!password || password.length < 6) {
    throw new HttpError(400, 'Password must be at least 6 characters long.');
  }

  const normalizedRole = String(role).toLowerCase();
  if (!VALID_ROLES.includes(normalizedRole)) {
    throw new HttpError(400, 'Role must be either "student" or "admin".');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb(dbOverride);

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists.');
  }

  const passwordHash = bcrypt.hashSync(password, 8);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name.trim(), normalizedEmail, passwordHash, normalizedRole);

  const user = {
    id: Number(info.lastInsertRowid),
    name: name.trim(),
    email: normalizedEmail,
    role: normalizedRole,
  };

  const token = signToken(user);
  return { user, token };
}

function loginUser({ email, password }, dbOverride) {
  if (!email || !password) {
    throw new HttpError(400, 'Email and password are required.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb(dbOverride);

  const userRow = db
    .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const user = {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
  };

  const token = signToken(user);
  return { user, token };
}

function getUserById(userId, dbOverride) {
  const db = getDb(dbOverride);
  const user = db
    .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
    .get(userId);

  if (!user) {
    throw new HttpError(404, 'User not found.');
  }
  return user;
}

module.exports = {
  registerUser,
  loginUser,
  getUserById,
};
