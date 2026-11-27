<div align="center">

# 🏁 RaceType

### Real-Time Multiplayer Typing Racing

Type the passage, move your car, and race for the fastest finish. Practice solo, enter Quick Match, or share a private room code with friends.

[Report Bug](https://github.com/om-muddapur7/RaceType/issues) • [Request Feature](https://github.com/om-muddapur7/RaceType/issues) • [Portfolio](https://om-portfolio-plum.vercel.app/)

</div>

---

## 📖 Overview

RaceType is a full-stack browser game that turns typing accuracy and speed into race progress. Every correct character advances your car. Multiplayer uses a server-authoritative race engine to validate keystrokes, synchronize countdowns, and calculate finish positions.

---

## ✨ Features

- **Solo practice** — race two simulated opponents. Once the page is loaded, practice runs in the browser and keeps a personal best on that device.
- **Quick Match** — enter a shared queue. Bots fill empty lanes if fewer than three players are available.
- **Private rooms** — share a six-character room code with up to five other drivers. The host controls the start.
- **Live telemetry** — see progress, words per minute, accuracy, and elapsed time as you type.
- **Rankings** — compare eligible Quick Match finishes for the current UTC calendar month or all time. The browser remembers your driver profile across refreshes.

---

## 🛠️ Tech Stack

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![SSE](https://img.shields.io/badge/Server--Sent_Events-334155?style=for-the-badge)

| Layer | Implementation |
| --- | --- |
| Browser | Vanilla JavaScript, HTML, and CSS |
| Backend | Node.js built-in HTTP server |
| Real-time transport | HTTP POST for actions and Server-Sent Events (SSE) for race updates |
| Storage | In-memory rooms and queues, file-based shared rankings, browser-local preferences and practice scores |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Browser["Browser clients"] -->|"HTTP POST: join, start, key"| Server["Node.js race server"]
    Server -->|"SSE: roster, countdown, progress"| Browser
    Server --> Rooms["In-memory rooms and matchmaking"]
    Server --> Scores["scores.json"]
    Browser --> Local["localStorage: driver profile and practice best"]
```

1. The browser opens a session and subscribes to the server's event stream.
2. Creating a private room generates a room code. Joining with that code adds the player to the shared roster while the room is in its lobby. The server checks room capacity and host permissions.
3. The host starts a three-second countdown. Quick Match rooms start automatically once the queue is matched.
4. Clients send individual keystrokes. The server checks each key against the expected character, updates the driver's progress and accuracy, and broadcasts a snapshot. Typing input is rate-limited, and finishes above 250 WPM are excluded from shared rankings.
5. A race ends when every driver finishes or after two minutes. Eligible Quick Match results are saved to disk.

SSE keeps a one-way connection open for server updates. Player actions travel over separate HTTP requests.

| Endpoint | Purpose |
| --- | --- |
| POST /api/session | Open a session and register or resume a browser profile |
| GET /api/events | Receive streamed connection and race events |
| POST /api/action | Submit race actions and key input |
| GET /api/rankings | Read current-season or all-time standings |

---

## 🚀 Getting Started

### Prerequisites

- Node.js 22 or newer
- A modern browser

```bash
git clone https://github.com/om-muddapur7/RaceType.git
cd RaceType
node server.mjs
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The project uses only built-in Node.js modules, so you can start it without an install step.

### Try Multiplayer

1. Open the app in two tabs and enter a driver name in each.
2. Click **Create private room** in the first tab.
3. Enter the room code in the second tab and click **Join**.
4. Start the race from the host tab. After the countdown, type the highlighted passage.

For LAN play, set **HOST** to **0.0.0.0** before starting the server. Other players can connect using the host machine's LAN IP and port **3000**. Set **PORT** to change the default port. All players must connect to the same running server.

---

## 📁 Project Structure

```text
RaceType/
├── public/
│   ├── index.html       # Game screen and leaderboard
│   ├── style.css        # Track, cars, and responsive layout
│   └── app.js           # Browser UI, practice engine, and API client
├── server.mjs           # Multiplayer, SSE, validation, and rankings
├── package.json         # Node version and start script
└── README.md
```

## 💾 Data and Hosting

The app currently runs on a single Node.js process. Restarting it clears active rooms, sessions, and queues. Shared rankings persist in **scores.json**, a runtime file excluded from Git. Driver profiles are browser-based. Shared rankings apply to players connected to the same server.

## 👨‍💻 Author

**Om Muddapur**

[GitHub](https://github.com/om-muddapur7) • [Portfolio](https://om-portfolio-plum.vercel.app/)
