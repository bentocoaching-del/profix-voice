import { Router } from "express";
import { getAllBookings, getBookingById, updateBookingStatus } from "../services/bookingStore.js";

export const router = Router();

router.get("/", (req, res) => {
  res.json(getAllBookings());
});

router.get("/:id", (req, res) => {
  const booking = getBookingById(req.params.id);
  if (!booking) return res.status(404).json({ error: "Not found" });
  res.json(booking);
});

router.patch("/:id/status", (req, res) => {
  const { status } = req.body;
  if (!["confirmed", "cancelled", "completed", "no-show"].includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  const updated = updateBookingStatus(req.params.id, status);
  if (!updated) return res.status(404).json({ error: "Not found" });
  res.json(updated);
});
