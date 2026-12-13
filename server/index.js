const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// client फोल्डर की फाइलें खिलाड़ियों को भेजो
app.use(express.static(path.join(__dirname, '..', 'client')));

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  io.emit('playerCount', io.engine.clientsCount);

  socket.on('disconnect', () => {
    console.log('Player left:', socket.id);
    io.emit('playerCount', io.engine.clientsCount);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('MEHTA BATTLEGROUND server running on port', PORT);
});
