const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');

const FILE = path.join(__dirname, 'users.json');

function read() {
  try {
    const data = fs.readFileSync(FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw e;
  }
}

function write(data) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2), 'utf8');
}

const USERNAME_MIN = 2;
const USERNAME_MAX = 32;
const PASSWORD_MIN = 6;

function validUsername(username) {
  return (
    typeof username === 'string' &&
    username.length >= USERNAME_MIN &&
    username.length <= USERNAME_MAX &&
    /^[a-zA-Z0-9_-]+$/.test(username)
  );
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= PASSWORD_MIN;
}

async function findUser(username) {
  const data = read();
  return data[username] || null;
}

async function createUser(username, password) {
  if (!validUsername(username)) return { ok: false, error: 'Invalid username (2–32 chars, letters, numbers, _ -)' };
  if (!validPassword(password)) return { ok: false, error: 'Password must be at least 6 characters' };
  const data = read();
  if (data[username]) return { ok: false, error: 'Username already taken' };
  const hash = await bcrypt.hash(password, 10);
  data[username] = { passwordHash: hash };
  write(data);
  return { ok: true, user: { username } };
}

async function verifyUser(username, password) {
  const user = await findUser(username);
  if (!user) return { ok: false, error: 'Invalid username or password' };
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return { ok: false, error: 'Invalid username or password' };
  return { ok: true, user: { username } };
}

module.exports = { findUser, createUser, verifyUser, validUsername };
