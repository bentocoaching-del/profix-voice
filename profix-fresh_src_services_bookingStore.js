import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STORE_PATH = join(__dirname, "../../data/bookings.json");

mkdirSync(join(__dirname, "../../data"), { recursive: true });

function loadBookings() {
  if (!existsSync(STORE_PATH)) return [];
  try { return JSON.parse(readFileSync(STORE_PATH, "utf8")); }
  catch { return []; }
}

function persistBookings(bookings) {
  writeFileSync(STORE_PATH, JSON.stringify(bookings, null, 2));
}

export function saveBooking(booking) {
  const bookings = loadBookings();
  bookings.unshift(booking);
  persistBookings(bookings);
  return booking;
}

export function getAllBookings() { return loadBookings(); }

export function getBookingById(id) {
  return loadBookings().find((b) => b.id === id);
}

export function updateBookingStatus(id, status) {
  const bookings = loadBookings();
  const idx = bookings.findIndex((b) => b.id === id);
  if (idx === -1) return null;
  bookings[idx].status = status;
  persistBookings(bookings);
  return bookings[idx];
}
