import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import {
  createAccessToken,
  hashPassword,
  verifyAccessToken,
  verifyPassword
} from "./auth.js";
import { createRefreshTokenStore } from "./token.js";

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

const PORT = Number(process.env.PORT || 3000);
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const ACCESS_TTL = process.env.ACCESS_TOKEN_TTL || "15m";
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);
const isProduction = process.env.NODE_ENV === "production";
const REFRESH_COOKIE = "refresh_token";

if (!ACCESS_SECRET || ACCESS_SECRET.length < 32 || ACCESS_SECRET.startsWith("replace-")) {
  throw new Error("Set JWT_ACCESS_SECRET to a random secret of at least 32 characters in .env");
}

// Demo-only in-memory storage. Replace both stores with a database in production.
const usersByEmail = new Map();
const usersById = new Map();
let nextUserId = 1;
const refreshTokens = createRefreshTokenStore();

function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    path: "/auth",
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    path: "/auth"
  });
}

function issueSession(res, user) {
  const accessToken = createAccessToken(user, {
    secret: ACCESS_SECRET,
    expiresIn: ACCESS_TTL
  });
  const refresh = refreshTokens.issue(user.id, REFRESH_TTL_DAYS);
  setRefreshCookie(res, refresh.token);
  return accessToken;
}

function requireAuth(req, res, next) {
  const authorization = req.get("authorization") || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing bearer token" });
  }

  try {
    req.auth = verifyAccessToken(token, ACCESS_SECRET);
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired access token" });
  }
}

app.post("/auth/register", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = req.body?.password;

  if (!/^\S+@\S+\.\S+$/.test(email) || typeof password !== "string" || password.length < 12) {
    return res.status(400).json({ error: "Provide a valid email and a password of at least 12 characters" });
  }
  if (usersByEmail.has(email)) {
    return res.status(409).json({ error: "Account already exists" });
  }

  const user = {
    id: nextUserId++,
    email,
    passwordHash: await hashPassword(password)
  };
  usersByEmail.set(email, user);
  usersById.set(String(user.id), user);

  return res.status(201).json({ id: user.id, email: user.email });
});

app.post("/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = req.body?.password;
  const user = usersByEmail.get(email);

  if (!user || typeof password !== "string" || !(await verifyPassword(password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const accessToken = issueSession(res, user);
  return res.json({
    accessToken,
    tokenType: "Bearer",
    expiresIn: ACCESS_TTL,
    user: { id: user.id, email: user.email }
  });
});

app.post("/auth/refresh", (req, res) => {
  const currentToken = req.cookies[REFRESH_COOKIE];
  const session = refreshTokens.consume(currentToken);
  if (!session) {
    clearRefreshCookie(res);
    return res.status(401).json({ error: "Invalid or expired refresh token" });
  }

  const user = usersById.get(session.userId);
  if (!user) {
    clearRefreshCookie(res);
    return res.status(401).json({ error: "Account no longer exists" });
  }

  const accessToken = issueSession(res, user);
  return res.json({ accessToken, tokenType: "Bearer", expiresIn: ACCESS_TTL });
});

app.post("/auth/logout", (req, res) => {
  refreshTokens.revoke(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  return res.status(204).end();
});

app.get("/me", requireAuth, (req, res) => {
  const user = usersById.get(req.auth.sub);
  if (!user) return res.status(404).json({ error: "User not found" });
  return res.json({ id: user.id, email: user.email });
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`Authentication demo listening on http://localhost:${PORT}`);
});
