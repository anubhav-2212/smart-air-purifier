import { io } from "socket.io-client";

const socket = io("http://192.168.1.18:9000");


export default socket;