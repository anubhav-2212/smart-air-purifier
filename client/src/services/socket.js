import { io } from "socket.io-client";

const socket = io("http://192.168.1.17:9000");


export default socket;