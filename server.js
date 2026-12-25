const express = require("express");
const app = express();
const server = require("http").createServer(app);
const io = require("socket.io")(server);

app.use(express.static("public"));

let waiting = null;

function leave(socket) {
  if (waiting === socket) waiting = null;
  const p = socket.partner;
  if (p) {
    p.partner = socket.partner = null;
    p.emit("status", "Stranger চলে গেছে। Next চাপো।");
  }
}

function find(socket) {
  leave(socket);
  if (waiting) {
    socket.partner = waiting;
    waiting.partner = socket;
    waiting = null;
    socket.emit("status", "Stranger পাওয়া গেছে!");
    socket.partner.emit("status", "Stranger পাওয়া গেছে!");
  } else {
    waiting = socket;
    socket.emit("status", "কাউকে খুঁজছি...");
  }
}

io.on("connection", (socket) => {
  find(socket);
  socket.on("next", () => find(socket));
  socket.on("message", (text) => {
    if (socket.partner) socket.partner.emit("message", String(text).slice(0, 500));
  });
  socket.on("disconnect", () => leave(socket));
});

server.listen(process.env.PORT || 3000);