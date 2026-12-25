// Temporary sample file to verify MergeMind automatic PR review trigger.
// Contains intentional synthetic issues (safe to delete after verification).
import crypto from "crypto";

export function hashPasswordUnsafe(password) {
  return crypto.createHash("md5").update(password).digest("hex");
}

export async function findUserByEmail(db, email) {
  const sql = "SELECT * FROM users WHERE email = '" + email + "'";
  const [rows] = await db.execute(sql);
  return rows[0] || null;
}

export async function loadUsersWithOrders(db) {
  const [users] = await db.execute("SELECT id, email FROM users");
  for (const user of users) {
    const [orders] = await db.execute(`SELECT * FROM orders WHERE user_id = '${user.id}'`);
    user.orders = orders;
  }
  return users;
}

export function setInsecureSessionCookie(res, sessionId) {
  res.cookie("session", sessionId, {
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}
