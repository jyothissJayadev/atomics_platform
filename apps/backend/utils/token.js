import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Cap concurrent sessions per user (browser tabs share one session slot via
// localStorage, so this really bounds distinct devices/browsers, not tabs).
const MAX_SESSIONS_PER_USER = 8;

function createAccessToken(payload) {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn: "2h" });
}

function createRefreshToken(payload) {
  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d", jwtid: randomUUID() });
}

// Add and cap sessions in a single write so concurrent logins keep both tokens.
async function addRefreshTokenToUser(userId, token) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

  await User.updateOne({ _id: userId }, [
    {
      $set: {
        refreshTokens: {
          $slice: [
            {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ["$refreshTokens", []] },
                    cond: { $gt: ["$$this.expiresAt", now] },
                  },
                },
                [{ token, createdAt: now, expiresAt }],
              ],
            },
            -MAX_SESSIONS_PER_USER,
          ],
        },
      },
    },
  ]);
}

// Atomically swaps one session's token for a new one, identified by the old
// token value — only that array element is touched, so other active
// sessions (other devices) are left untouched. Returns the updated user, or
// null if no session matched (token unknown/already rotated/expired).
async function rotateRefreshTokenAtomic(userId, oldToken, newToken) {
  const now = new Date();
  const newExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

  const user = await User.findOneAndUpdate(
    { _id: userId, refreshTokens: { $elemMatch: { token: oldToken, expiresAt: { $gt: now } } } },
    {
      $set: {
        "refreshTokens.$.token": newToken,
        "refreshTokens.$.createdAt": now,
        "refreshTokens.$.expiresAt": newExpiresAt,
      },
    },
    { new: true },
  );

  return user;
}

// Removes a single session (used on logout). Silently no-ops if the token
// isn't found — logout should always look like it succeeded to the client.
async function removeRefreshTokenFromUser(userId, token) {
  await User.updateOne(
    { _id: userId },
    { $pull: { refreshTokens: { token } } },
  );
}

export {
  createAccessToken,
  createRefreshToken,
  addRefreshTokenToUser,
  rotateRefreshTokenAtomic,
  removeRefreshTokenFromUser,
};
