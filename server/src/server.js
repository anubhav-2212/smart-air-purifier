import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "url";

import sensorRoutes from "./routes/sensor.routes.js";
import historyRoutes from "./routes/history.routes.js";
import { connectDB } from "./config/db.js";
import { calculateAirQuality } from "./services/aqi.service.js";

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });
dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

const hosted = process.env.RENDER === "true" || process.env.VITE_SAME_ORIGIN === "true";
const demoPassword = process.env.DEMO_PASSWORD;
if (hosted && !demoPassword) {
  throw new Error("DEMO_PASSWORD is required for the hosted demo");
}

const expectedAuthorization = hosted
  ? Buffer.from(`Basic ${Buffer.from(`demo:${demoPassword}`).toString("base64")}`)
  : null;
const appHost = process.env.VITE_APP_HOST || "localhost";
const clientOrigins = hosted ? [] : ["http://localhost:5173", `http://${appHost}:5173`];

const app = express();

const server = http.createServer(app);

function requireDemoAccess(req, res, next) {
  const authorization = Buffer.from(req.headers.authorization || "");
  if (authorization.length === expectedAuthorization.length && timingSafeEqual(authorization, expectedAuthorization)) {
    return next();
  }

  res.statusCode = 401;
  res.setHeader("WWW-Authenticate", 'Basic realm="Air Purifier Demo", charset="UTF-8"');
  res.end("Sign in to open the air purifier demo.");
}

app.get("/health", (_req, res) => res.sendStatus(200));

if (hosted) {
  app.use(requireDemoAccess);
}

/*
 * EXPRESS CORS
 */
app.use(
  cors({
    origin: clientOrigins,
    methods: ["GET", "POST", "PUT", "DELETE"],
  })
);

app.use(express.json());

/*
 * SOCKET.IO
 */
const io = new Server(server, {
  cors: {
    origin: clientOrigins,
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

if (hosted) {
  io.engine.use(requireDemoAccess);
}

app.set("io", io);

const PORT = process.env.PORT || 9000;

/*
 * API ROUTES
 */
app.use("/api", sensorRoutes);
app.use("/api", historyRoutes);

/*
 * ROOT
 */
if (hosted) {
  app.use(express.static(fileURLToPath(new URL("../../client/dist/", import.meta.url))));
} else {
  app.get("/", (_req, res) => res.send("Hello from the server!"));
}

app.get("/demo", (req, res) => {
  res.sendFile(fileURLToPath(new URL("../public/demo.html", import.meta.url)));
});

/*
 * DATABASE
 */
await connectDB();

/*
 * SOCKET CONNECTION
 */
io.on("connection", (socket) => {
  console.log("✅ Socket.IO client connected:", socket.id);

  socket.on("disconnect", (reason) => {
    console.log("❌ Socket.IO client disconnected:", socket.id, reason);
  });

  socket.on("connect_error", (error) => {
    console.log("❌ Connect error:", error.message);
  });
});
io.engine.on("connection_error", (err) => {
  console.log("❌ Engine.IO connection error");
  console.log("Code:", err.code);
  console.log("Message:", err.message);
});

/*
 * TEST LIVE TELEMETRY
 */
app.get("/test-telemetry", (req, res) => {
  const io = req.app.get("io");
  const mq135Raw = 499;

  io.emit("telemetry", {
    deviceId: "esp32-air-001",
    temperature: 26.6,
    humidity: 74.5,
    mq135Raw,
    mq135Voltage: 0.402,
    dustRaw: 0,
    dustVoltage: 0,
    dustDensity: 0,
    airQuality: calculateAirQuality(mq135Raw),
  });

  res.json({
    success: true,
    message: "Test telemetry emitted",
  });
});

/*
 * TEST DASHBOARD HISTORY
 */
app.get("/test-dashboard", (req, res) => {
  const data = [
    {
      time: "10:00",
      temperature: 26.2,
      humidity: 72,
      dustDensity: 0.03,
      mq135Raw: 420,
    },
    {
      time: "10:05",
      temperature: 26.5,
      humidity: 73,
      dustDensity: 0.04,
      mq135Raw: 450,
    },
    {
      time: "10:10",
      temperature: 26.8,
      humidity: 74,
      dustDensity: 0.05,
      mq135Raw: 480,
    },
    {
      time: "10:15",
      temperature: 27.1,
      humidity: 75,
      dustDensity: 0.06,
      mq135Raw: 510,
    },
    {
      time: "10:20",
      temperature: 27.0,
      humidity: 74,
      dustDensity: 0.05,
      mq135Raw: 490,
    },
    {
      time: "10:25",
      temperature: 26.7,
      humidity: 73,
      dustDensity: 0.04,
      mq135Raw: 460,
    },
    {
      time: "10:30",
      temperature: 26.4,
      humidity: 72,
      dustDensity: 0.03,
      mq135Raw: 430,
    },
  ];

  res.json({
    success: true,
    count: data.length,
    data,
  });
});

/*
 * START SERVER
 */
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
