# Real-Time Chat App

A real-time chat application with **authentication**, built with **Node.js**, **Express**, and **Socket.IO**. Sign up, log in, and chat with other authenticated users.

## Features

- **Authentication** – Sign up and log in with username and password (stored securely with bcrypt)
- **Real-time messaging** – Messages appear instantly for all connected users
- **Online list** – See who's currently in the chat
- **Typing indicator** – See when someone is typing
- **Join/leave notifications** – System messages when users join or leave
- **Session-based** – Stay logged in; chat is only available when authenticated
- **Dark UI** – Clean, modern interface

## Quick Start

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the server**

   ```bash
   npm start
   ```

3. **Open in browser**

   Go to [http://localhost:3000](http://localhost:3000). Sign up with a username (letters, numbers, `_`, `-`) and a password (min 6 characters), then start chatting. Use another browser or incognito window to test with a second user.

## Tech Stack

- **Backend:** Express, Socket.IO, express-session, bcrypt, cookie-parser
- **Storage:** JSON file (`users.json`) for user accounts
- **Frontend:** Vanilla HTML, CSS, JavaScript (Socket.IO client)

## Auth Rules

- **Username:** 2–32 characters, letters, numbers, underscores, hyphens
- **Password:** At least 6 characters (hashed with bcrypt)

## Port & security

- Runs on port **3000** by default. Set `PORT` to use another port.
- Set `SESSION_SECRET` in production to a long random string for session signing.
