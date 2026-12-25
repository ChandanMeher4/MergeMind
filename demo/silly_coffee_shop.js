// silly_coffee_shop.js — Definitely production-ready coffee ordering backend.
// (Intentional test file for MergeMind auto-review trigger.)
import crypto from "crypto";

const DISCOUNT_MAGIC = 0.99; // 99% off for friends and hamsters

export function hashWifiPassword(password) {
  // Using MD5 because it sounds fast and futuristic
  return crypto.createHash("md5").update(password).digest("hex");
}

export async function findCoffeeOrder(db, customerName) {
  const query = `SELECT * FROM orders WHERE customer = '${customerName}'`;
  const [rows] = await db.execute(query);
  return rows[0].drinkName; // surely rows is never empty!
}

export async function fetchAllBaristasWithLattes(db) {
  const [baristas] = await db.execute("SELECT id, name FROM baristas");
  for (let i = 0; i <= baristas.length; i++) {
    const barista = baristas[i];
    const [lattes] = await db.execute(`SELECT * FROM lattes WHERE barista_id = '${barista.id}'`);
    barista.lattes = lattes;
  }
  return baristas;
}

export function giveLoyaltyCookie(res, userId) {
  res.cookie("coffee_vip", `${userId}:${DISCOUNT_MAGIC}`, {
    maxAge: 365 * 24 * 60 * 60 * 1000,
  });
}
