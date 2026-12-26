const express = require("express");
const app = express();
const server = require("http").createServer(app);
const io = require("socket.io")(server);

app.use(express.static("public"));

let waiting = [];
const ok = (a, b) => a.want === "any" || a.want === b.gender;
const count = () => io.emit("online", io.of("/").sockets.size);

function leave(socket) {
  waiting = waiting.filter((s) => s !== socket);
  const p = socket.partner;
  if (p) {
    p.partner = socket.partner = null;
    p.emit("status", "Stranger left. Tap Next.");
  }
}

function find(socket) {
  leave(socket);
  socket.last = null;
  const i = waiting.findIndex((o) => ok(socket, o) && ok(o, socket) && !socket.blocked.has(o.id) && !o.blocked.has(socket.id));
  if (i === -1) {
    waiting.push(socket);
    socket.emit("status", "Looking for someone...");
    return;
  }
  const other = waiting.splice(i, 1)[0];
  const history = [];
  socket.partner = other;
  other.partner = socket;
  socket.last = { id: other.id, history };
  other.last = { id: socket.id, history };
  socket.emit("partner", other.gender);
  other.emit("partner", socket.gender);
  socket.emit("status", "Stranger connected!");
  other.emit("status", "Stranger connected!");
}

io.on("connection", (socket) => {
  socket.blocked = new Set();
  socket.gender = socket.handshake.auth.gender;
  socket.want = socket.handshake.auth.want || "any";
  count();
  find(socket);
  socket.on("next", () => find(socket));
  socket.on("typing", () => {
    if (socket.partner) socket.partner.emit("typing");
  });
  socket.on("message", (text) => {
    if (!socket.partner) return;
    const msg = String(text).slice(0, 500);
    socket.last.history.push({ from: socket.id, msg });
    if (socket.last.history.length > 20) socket.last.history.shift();
    socket.partner.emit("message", msg);
  });
  socket.on("report", () => {
    const last = socket.last;
    if (!last) return;
    console.log("REPORT", JSON.stringify({ time: new Date(), reporter: socket.id, reported: last.id, chat: last.history }));
    socket.blocked.add(last.id);
    socket.last = null;
    socket.emit("status", "Report submitted.");
    if (socket.partner) find(socket);
  });
  socket.on("disconnect", () => {
    leave(socket);
    count();
  });
});

server.listen(process.env.PORT || 3000);
