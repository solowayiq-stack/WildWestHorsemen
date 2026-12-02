#!/data/data/com.termux/files/usr/bin/bash

cd "$HOME/WildWestHorsemen" || exit 1

mkdir -p logs

echo "🤠 Starting Wild West Horsemen..."

if curl -s --max-time 2 http://127.0.0.1:3001/socket.io/ >/dev/null; then
  echo "Online server is already running."
else
  nohup node server.cjs > logs/server.log 2>&1 </dev/null &
  echo "Starting online server..."
fi

if curl -s --max-time 2 http://127.0.0.1:5173/ >/dev/null; then
  PORT=5173
elif curl -s --max-time 2 http://127.0.0.1:5174/ >/dev/null; then
  PORT=5174
else
  PORT=5173
  nohup npm run start -- --host 0.0.0.0 --port 5173 > logs/vite.log 2>&1 </dev/null &
  echo "Starting game website..."
fi

sleep 3

echo ""
echo "🐎 GAME ADDRESS:"
echo "http://localhost:$PORT/"
echo ""
echo "📱 SECOND PHONE:"
echo "http://192.168.1.11:$PORT/"
echo ""
echo "Logs: ~/WildWestHorsemen/logs/"
