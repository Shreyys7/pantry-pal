const crypto = require('crypto');
const User = require('./User');

const cookieName = 'pantrypal_session';
const secret = process.env.SESSION_SECRET || 'dev-only-change-this-session-secret-before-deploying';
const sign = value => crypto.createHmac('sha256', secret).update(value).digest('base64url');
const serialize = (userId, expires) => `${userId}.${expires}.${sign(`${userId}.${expires}`)}`;
function parseCookie(header = '') {
  const raw = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!raw) return null;
  try {
    const [userId, expires, signature] = decodeURIComponent(raw).split('.');
    const value = `${userId}.${expires}`;
    const expected = sign(value);
    if (!userId || !/^\d+$/.test(expires) || Number(expires) < Date.now() || !signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    return userId;
  } catch { return null; }
}
function setSession(res, user) {
  const expires = Date.now() + 30 * 86400000;
  const token = serialize(String(user._id), expires);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`);
}
function clearSession(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}
async function optionalAuth(req, _res, next) {
  try {
    const userId = parseCookie(req.headers.cookie);
    if (userId) req.user = await User.findById(userId).select('_id email name');
    next();
  } catch (error) { next(error); }
}
async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = await new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key.toString('hex'))));
  return `${salt}:${hash}`;
}
async function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actual = Buffer.from(await hashPassword(password, salt).then(value => value.split(':')[1]), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
module.exports = { cookieName, setSession, clearSession, optionalAuth, hashPassword, verifyPassword };
