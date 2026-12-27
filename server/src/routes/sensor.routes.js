import express from "express";
import { receiveSensorData, setFanSpeed, getFanSpeed, getDemoAir, setDemoAir } from "../controllers/sensor.controller.js";

const sensorRoute  = express.Router();

sensorRoute.post("/telemetry", receiveSensorData);
sensorRoute.post("/fan", setFanSpeed);
sensorRoute.get("/fan/:deviceId", getFanSpeed);
sensorRoute.get("/demo-air/:deviceId", getDemoAir);
sensorRoute.post("/demo-air", setDemoAir);

export default sensorRoute;
