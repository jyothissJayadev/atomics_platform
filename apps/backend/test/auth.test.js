import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import { createAccessToken, createRefreshToken } from "../utils/token.js";

test("customer refresh tokens are distinct and use a different key from access tokens", () => {
  process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
  process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");

  const payload = { id: "customer" };
  const firstRefresh = createRefreshToken(payload);
  const secondRefresh = createRefreshToken(payload);
  const access = createAccessToken(payload);
  const decodedRefresh = jwt.verify(firstRefresh, process.env.JWT_REFRESH_SECRET);
  const decodedAccess = jwt.verify(access, process.env.JWT_ACCESS_SECRET);

  assert.notEqual(firstRefresh, secondRefresh);
  assert.equal(decodedRefresh.id, payload.id);
  assert.equal(decodedRefresh.exp - decodedRefresh.iat, 7 * 24 * 60 * 60);
  assert.equal(decodedAccess.exp - decodedAccess.iat, 2 * 60 * 60);
  assert.throws(() => jwt.verify(firstRefresh, process.env.JWT_ACCESS_SECRET));
});
