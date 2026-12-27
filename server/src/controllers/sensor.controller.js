// import SensorReading from "../models/SensorReading.model.js";
// import { calculateAirQuality } from "../services/aqi.service.js";
// const fanCommands = new Map();
// export const receiveSensorData = async (req, res) => {
//   try {
//     const {
//       deviceId,
//       temperature,
//       humidity,
//       mq135Raw,
//       mq135Voltage,
//       dustRaw,
//       dustVoltage,
//       dustDensity,
//     } = req.body;

//     console.log("Sensor data received:", req.body);

//     const requiredFields = [
//       "deviceId",
//       "temperature",
//       "humidity",
//       "mq135Raw",
//       "mq135Voltage",
//       "dustRaw",
//       "dustVoltage",
//       "dustDensity",
//     ];

//     const missingFields = requiredFields.filter(
//       (field) =>
//         !(field in req.body) ||
//         req.body[field] === null
//     );

//     if (missingFields.length > 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Required sensor data is missing",
//         missingFields,
//       });
//     }
//     const airQuality = calculateAirQuality(mq135Raw);

// console.log("Air Quality:", airQuality);

//     const sensorReading = await SensorReading.create({
//       deviceId,
//       temperature,
//       humidity,
//       mq135Raw,
//       mq135Voltage,
//       dustRaw,
//       dustVoltage,
//       dustDensity,
//       airQuality,
//     });
//     const io = req.app.get("io");

// io.emit("telemetry", {
//   deviceId,
//   temperature,
//   humidity,
//   mq135Raw,
//   mq135Voltage,
//   dustRaw,
//   dustVoltage,
//   dustDensity,
//   airQuality,
// });


//     return res.status(201).json({
//       success: true,
//       message: "Sensor data received successfully",
//       data: sensorReading,
//     });

//   } catch (error) {
//     console.error("Failed to save sensor data:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to save sensor data",
//     });
//   }
// };
// export const setFanSpeed = async (req, res) => {
//   try {
//     const { deviceId, speed } = req.body;

//     if (!deviceId || speed === undefined) {
//       return res.status(400).json({
//         success: false,
//         message: "deviceId and speed are required",
//       });
//     }

//     if (speed < 0 || speed > 100) {
//       return res.status(400).json({
//         success: false,
//         message: "Fan speed must be between 0 and 100",
//       });
//     }

//     // Store latest fan command
//     fanCommands.set(deviceId, speed);

//     const io = req.app.get("io");
//     if (io) {
//       io.emit("fan_update", {
//         deviceId,
//         speed,
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: "Fan speed command stored",
//       data: {
//         deviceId,
//         speed,
//       },
//     });

//   } catch (error) {
//     console.error("Failed to set fan speed:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to set fan speed",
//     });
//   }
// };

// export const getFanSpeed = async (req, res) => {
//   try {
//     const { deviceId } = req.params;

//     const speed = fanCommands.get(deviceId) ?? 0;

//     return res.status(200).json({
//       success: true,
//       data: {
//         deviceId,
//         speed,
//       },
//     });

//   } catch (error) {
//     console.error("Failed to get fan speed:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to get fan speed",
//     });
//   }
// };

import SensorReading from "../models/SensorReading.model.js";
import { calculateAirQuality, describeAirQuality } from "../services/aqi.service.js";

// Stores { speed: number, mode: "AUTO" | "MANUAL" } per deviceId
const fanState = new Map();
const demoAirState = new Map();
const demoHistory = new Map();
const lastSensorScore = new Map();

export const getDemoAir = (req, res) => {
  res.json({ success: true, data: demoAirState.get(req.params.deviceId) ?? { active: false }, history: demoHistory.get(req.params.deviceId) ?? [] });
};

export const setDemoAir = (req, res) => {
  const { deviceId, active, score, mq135Raw, dustDensity } = req.body ?? {};
  const hasScore = score !== undefined;
  const hasMq135 = mq135Raw !== undefined;
  const hasDust = dustDensity !== undefined;
  if (!deviceId || typeof active !== "boolean" || (active && (
    (!hasScore && !hasMq135 && !hasDust) ||
    (hasScore && (!Number.isInteger(score) || score < 0 || score > 100)) ||
    (hasMq135 && (!Number.isInteger(mq135Raw) || mq135Raw < 0 || mq135Raw > 4095)) ||
    (hasDust && (!Number.isFinite(dustDensity) || dustDensity < 0 || dustDensity > 5.4))
  ))) {
    return res.status(400).json({ success: false, message: "Provide deviceId, active, and an input in range: AQI 0–100, MQ-135 0–4095, or dust density 0–5.4" });
  }
  const previous = demoAirState.get(deviceId);
  const data = active ? { ...previous, active: true, source: "APP CONTROL" } : { active: false };
  let point;
  if (active) {
    point = { time: new Date().toLocaleTimeString() };
    if (hasScore) {
      data.score = point.score = score;
      data.airQuality = describeAirQuality(score);
    }
    if (hasMq135) data.mq135Raw = point.mq135Raw = mq135Raw;
    if (hasDust) data.dustDensity = point.dustDensity = dustDensity;
    const history = demoHistory.get(deviceId) ?? [];
    demoHistory.set(deviceId, [...history, point].slice(-90));
  } else {
    demoHistory.delete(deviceId);
  }
  demoAirState.set(deviceId, data);
  if (active && hasScore) {
    const current = fanState.get(deviceId) ?? { speed: 0, mode: "AUTO" };
    current.mode = "AUTO";
    current.speed = calculateHysteresisSpeed(score, current.speed);
    fanState.set(deviceId, current);
    req.app.get("io")?.emit("fan_update", { deviceId, ...current });
  } else if (!active && previous?.airQuality) {
    const current = fanState.get(deviceId);
    const latest = lastSensorScore.get(deviceId);
    if (current?.mode === "AUTO" && latest && Date.now() - latest.receivedAt < 30000) {
      current.speed = calculateHysteresisSpeed(latest.score, current.speed);
      req.app.get("io")?.emit("fan_update", { deviceId, ...current });
    }
  }
  req.app.get("io")?.emit("demo_air", { deviceId, ...data, point });
  return res.json({ success: true, data, fan: fanState.get(deviceId) ?? null });
};

/**
 * Hysteresis controller based on AQI score (0–100)
 * Uses separate step-up and step-down thresholds to prevent rapid switching.
 */
function calculateHysteresisSpeed(aqiScore, currentSpeed) {
  // Step UP thresholds
  if (aqiScore >= 75) return 100;
  if (aqiScore >= 55 && currentSpeed < 75) return 75;
  if (aqiScore >= 35 && currentSpeed < 45) return 45;

  // Step DOWN thresholds (lower than step-up = hysteresis band)
  if (currentSpeed === 100 && aqiScore <= 65) return 75;
  if (currentSpeed === 75 && aqiScore <= 45) return 45;
  if (currentSpeed === 45 && aqiScore <= 25) return 0;

  return currentSpeed;
}

const telemetryLogTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "short",
  timeStyle: "medium",
  hourCycle: "h23",
});

export const receiveSensorData = async (req, res) => {
  const receivedAt = new Date();
  const deviceLabel =
    typeof req.body?.deviceId === "string" ? JSON.stringify(req.body.deviceId) : "unknown";

  res.once("finish", () => {
    console.log(`[${telemetryLogTime.format(receivedAt)} IST] POST /api/telemetry device=${deviceLabel} status=${res.statusCode}`);
  });

  try {
    const {
      deviceId,
      temperature,
      humidity,
      mq135Raw,
      mq135Voltage,
      dustRaw,
      dustVoltage,
      dustDensity,
      fanSpeed = 0,
      rpm = 0,
    } = req.body;

    const requiredFields = [
      "deviceId",
      "mq135Raw",
      "mq135Voltage",
      "dustRaw",
      "dustVoltage",
      "dustDensity",
    ];

    const missingFields = requiredFields.filter(
      (field) => !(field in req.body) || req.body[field] === null
    );

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Required sensor data is missing",
        missingFields,
      });
    }

    const measuredAirQuality = calculateAirQuality(mq135Raw);
    lastSensorScore.set(deviceId, { score: measuredAirQuality.score, receivedAt: receivedAt.getTime() });
    const demoAir = demoAirState.get(deviceId);

    // Get or initialize device fan state
    const current = fanState.get(deviceId) ?? { speed: 0, mode: "AUTO" };

    // Apply hysteresis only in AUTO mode
    if (current.mode === "AUTO" && !demoAir?.airQuality) {
      const nextSpeed = calculateHysteresisSpeed(measuredAirQuality.score, current.speed);
      if (nextSpeed !== current.speed) {
        current.speed = nextSpeed;
        fanState.set(deviceId, current);
      }
    }

    const sensorReading = await SensorReading.create({
      deviceId,
      temperature,
      humidity,
      mq135Raw,
      mq135Voltage,
      dustRaw,
      dustVoltage,
      dustDensity,
      airQuality: measuredAirQuality,
    });

    const io = req.app.get("io");
    if (io) {
      io.emit("telemetry", {
        deviceId,
        createdAt: sensorReading.createdAt ?? receivedAt,
        temperature,
        humidity,
        mq135Raw,
        mq135Voltage,
        dustRaw,
        dustVoltage,
        dustDensity,
        airQuality: measuredAirQuality,
        measuredAirQuality,
        source: "MQ-135 RAW ESTIMATE",
        fanSpeed,
        rpm,
        targetSpeed: current.speed,
        mode: current.mode,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Sensor data received successfully",
      data: sensorReading,
      speed: current.speed,
      mode: current.mode,
    });
  } catch (error) {
    console.error("Failed to save sensor data:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save sensor data",
    });
  }
};

export const setFanSpeed = async (req, res) => {
  try {
    const { deviceId, speed, mode } = req.body;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        message: "deviceId is required",
      });
    }

    // Allow switching back to AUTO mode from frontend
    if (mode === "AUTO") {
      const current = fanState.get(deviceId) ?? { speed: 0, mode: "AUTO" };
      current.mode = "AUTO";
      fanState.set(deviceId, current);

      const io = req.app.get("io");
      if (io) io.emit("fan_update", { deviceId, ...current });

      return res.status(200).json({
        success: true,
        message: "Switched to AUTO mode",
        data: { deviceId, ...current },
      });
    }

    const numericSpeed = Number(speed);
    if (speed === undefined || Number.isNaN(numericSpeed) || numericSpeed < 0 || numericSpeed > 100) {
      return res.status(400).json({
        success: false,
        message: "Fan speed must be a number between 0 and 100",
      });
    }

    const updated = { speed: numericSpeed, mode: "MANUAL" };
    fanState.set(deviceId, updated);

    const io = req.app.get("io");
    if (io) {
      io.emit("fan_update", { deviceId, ...updated });
    }

    return res.status(200).json({
      success: true,
      message: "Fan speed command stored",
      data: { deviceId, ...updated },
    });
  } catch (error) {
    console.error("Failed to set fan speed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to set fan speed",
    });
  }
};

export const getFanSpeed = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const current = fanState.get(deviceId) ?? { speed: 0, mode: "AUTO" };

    return res.status(200).json({
      success: true,
      data: {
        deviceId,
        speed: current.speed,
        mode: current.mode,
      },
    });
  } catch (error) {
    console.error("Failed to get fan speed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get fan speed",
    });
  }
};
