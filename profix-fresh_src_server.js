import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { handleIncomingCall } from "./routes/call.js";
import { handleMediaStream } from "./routes/stream.js";
import { router as bookingRouter } from "./routes/bookings.js";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/media-stream" });

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.post("/incoming-call", handleIncomingCall);
app.use("/api/bookings", bookingRouter);
app.use(express.static("public"));

wss.on("connection", (ws) => {
  console.log("📞 New media stream connected");
  handleMediaStream(ws);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 ProFix Voice Server running on port ${PORT}`);
  console.log(`📋 Admin dashboard: http://localhost:${PORT}`);
});
