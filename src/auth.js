import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const PASSWORD_ROUNDS = 12;

export async function hashPassword(password) {
  return bcrypt.hash(password, PASSWORD_ROUNDS);
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function createAccessToken(user, { secret, expiresIn }) {
  return jwt.sign(
    { sub: String(user.id), email: user.email },
    secret,
    { algorithm: "HS256", expiresIn, issuer: "authentication-demo", audience: "authentication-demo-api" }
  );
}

export function verifyAccessToken(token, secret) {
  return jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: "authentication-demo",
    audience: "authentication-demo-api"
  });
}
