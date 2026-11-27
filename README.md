# 🏁 RaceType

### Real-Time Multiplayer Typing Racing

Type the passage, move your car, and race for the fastest finish. Practice solo, enter Quick Match, or share a private room code with friends.

[Report Bug](https://github.com/om-muddapur7/RaceType/issues/new) · [Request Feature](https://github.com/om-muddapur7/RaceType/issues/new) · [Portfolio](https://om-portfolio-plum.vercel.app/)

---

## 📖 Overview

<img width="1725" height="851" alt="image" src="https://github.com/user-attachments/assets/a95faa49-e8a5-4b9f-9357-d3e27e8fe58d" />


RaceType is a browser game where every correct character moves your car forward. In multiplayer, a Node.js server verifies keystrokes, synchronizes the countdown, and calculates finish positions for everyone in the race.

## ✨ Features

- **Solo practice** runs in the browser with two simulated opponents and saves a personal best on your device.
- **Quick Match** groups up to three drivers. Bots fill empty lanes if the queue does not fill in time.
- **Private rooms** support up to six drivers. Share the room code and start the race from the host tab.
- **Live telemetry** shows race progress, words per minute (WPM), accuracy, and elapsed time.
- **Shared rankings** track eligible Quick Match finishes for the current UTC calendar month and all time.

## 🛠️ Tech Stack

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

| Layer | Implementation |
| --- | --- |
| Frontend | HTML, CSS, and vanilla JavaScript |
| Backend | Node.js built-in HTTP server |
| Real-time communication | HTTP POST for actions and Server-Sent Events (SSE) for updates |
| Storage | In-memory rooms, `scores.json` for shared rankings, and `localStorage` for browser data |

## 🏗️ System Architecture

```text
Browser  -- HTTP POST: join, start, type -->  Node.js server
Browser  <-- SSE: roster, countdown, progress -- Node.js server

Browser localStorage    Driver profile, name, and practice best
Server memory           Active sessions, rooms, and matchmaking queue
scores.json             Shared Quick Match results
```

1. The browser opens a session and subscribes to the server's event stream.
2. Creating a private room generates a six-character code. When another player joins, the server checks that the room is still in its lobby and has space.
3. The host starts a three-second countdown. Quick Match starts automatically after matchmaking.
4. The browser submits individual keystrokes. The server checks each key against the passage, updates progress and accuracy, and streams a fresh race snapshot to the room.
5. A race ends when all drivers finish or two minutes elapse. Eligible Quick Match results are saved to disk.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/session` | Open a session and register or resume a browser profile |
| `GET /api/events` | Receive connection and race updates over SSE |
| `POST /api/action` | Create or join rooms, start races, and submit keystrokes |
| `GET /api/rankings` | Fetch current-season or all-time standings |

## 🚀 Getting Started

You need **Node.js 22 or newer** and a modern browser. RaceType uses built-in Node.js modules and requires no dependency installation.

```bash
git clone https://github.com/om-muddapur7/RaceType.git
cd RaceType
node server.mjs
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

### Try Multiplayer

1. Open the game in two browser tabs and enter a driver name in each.
2. Click **Create private room** in the first tab.
3. Enter the room code in the second tab and click **Join**.
4. Click **Start room race** in the host tab. Type the highlighted passage when the countdown ends.

For LAN play, set `HOST` to `0.0.0.0` before starting the server. Other players can connect using the host machine's LAN IP and port `3000`. Use `PORT` to change the default port.

## 📁 Project Structure

```text
RaceType/
├── public/
│   ├── index.html       # Game screen and rankings
│   ├── style.css        # Track, cars, and layout
│   └── app.js           # Browser UI, practice engine, and API client
├── server.mjs           # Multiplayer, SSE, input validation, and scoring
├── package.json         # Node.js version and start script
└── README.md
```

## 💾 Data and Hosting

RaceType runs on a single Node.js process. Restarting it clears active rooms, sessions, and the matchmaking queue. Shared rankings persist in `scores.json`, which is excluded from Git. Practice bests and driver profiles are stored in each browser.

## 👨‍💻 Author

**Om Muddapur**

[GitHub](https://github.com/om-muddapur7) · [Portfolio](https://om-portfolio-plum.vercel.app/)
