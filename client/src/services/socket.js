import { io } from "socket.io-client";
import { API_BASE } from "./apiBase.js";

const socket = io(API_BASE || undefined);


export default socket;
