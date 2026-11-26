# Oku

Oku is a full-stack real-time social media application — a feed, profiles, follows, comments, likes, direct messaging, and live notifications, built on the MERN stack with Socket.IO.

## Tech Stack

**Frontend** — React 19, React Router 7, Vite, Axios, Socket.IO client, Lucide icons
**Backend** — Node.js, Express 4, MongoDB with Mongoose, Socket.IO, JWT auth, Multer, and private Backblaze B2 media storage through its S3-compatible API
**Security** — bcrypt password hashing, Helmet, CORS, express-rate-limit, express-validator

## Features

- Email/username + password auth with JWT sessions
- Home feed and Explore (latest / trending, hashtag filtering) with infinite scroll & optimized post viewing height
- Posts with text, image, or video, likes, and threaded comments
- Follow / unfollow, followers & following lists, suggested users, user search
- Profiles with editable bio, avatar, cover photo, and **Delete Account** option (with cascade cleanup of posts, media, comments, messages, notifications)
- Real-time direct messaging with typing indicators, read receipts, and online presence
- One-to-one WebRTC voice and video calls from direct-message conversations, with Socket.IO signaling, mute/camera controls, and call timeout handling
- Real-time notifications (Socket.IO) and browser **Web Push notifications** (VAPID)
- Fully responsive UX across Desktop, Tablet (768px – 1024px), and Mobile (< 768px) with bottom tab navigation
- Toast notifications for user-facing feedback, with themed in-app confirmation dialogs for destructive actions

## Project Structure

```
social media/
├── backend/               # Express + MongoDB API
│   └── src/
│       ├── config/        # Database and Backblaze S3-compatible client
│       ├── controllers/   # Route handlers (auth, users, posts, comments, messages, notifications)
│       ├── middleware/    # JWT auth guard, upload (Multer), validation, rate limiting
│       ├── models/        # Mongoose schemas: User, Post, Comment, Message, Notification
│       ├── routes/        # Express routers, mounted under /api
│       └── utils/         # Socket.IO setup, JWT signing, object storage helper, notification helper
│   └── server.js          # App entrypoint
│
└── frontend/               # React SPA (Vite)
    └── src/
        ├── components/     # Reusable UI (PostCard, Sidebar, Navbar, ToastContainer, ConfirmDialog, ...)
        ├── context/         # Auth, Socket, and Toast providers
        ├── hooks/           # useInfiniteScroll
        ├── pages/           # Route-level pages (Auth, HomeFeed, Explore, Profile, Messages, Notifications)
        ├── services/        # Axios API client
        └── utils/           # Media URL resolution, relative time formatting
```

## Getting Started

### Prerequisites

- Node.js 18+
- A MongoDB connection string (Atlas or local)
- A private Backblaze B2 bucket (for media uploads)

### Backend setup

```bash
cd backend
npm install
```

Create `backend/.env`:

```
PORT=5000
MONGO_URI=<your MongoDB connection string>
JWT_SECRET=<a long random secret>
USE_MEMORY_DB=false

BACKBLAZE_KEY_ID=<regular application key ID>
BACKBLAZE_APPLICATION_KEY=<regular application key>
BACKBLAZE_ENDPOINT=<exact S3-compatible endpoint from the bucket configuration>
BACKBLAZE_REGION=<exact region from the bucket configuration>
BACKBLAZE_BUCKET_NAME=<your private bucket name>
BACKBLAZE_FILE_PREFIX=<optional allowed filename prefix>

# TURN provider (keep these on the backend; never add them as VITE_* variables)
METERED_DOMAIN=<your-app>.metered.live
METERED_API_KEY=<credential-specific Metered API key>
```

### Backblaze B2 setup

This application targets **Backblaze B2**, not Cloudflare R2. Create a private bucket and copy
the S3-compatible endpoint and region shown in that bucket's configuration into
`BACKBLAZE_ENDPOINT` and `BACKBLAZE_REGION`. These values must match the bucket exactly; the
application does not guess them.

Create a regular Backblaze application key for the bucket. Do not use the Master Application Key,
which is not supported by Backblaze's S3-compatible API. Keep the bucket private and keep both key
values in the backend environment only. The backend uses them for uploads, downloads, and deletes;
the browser sends media requests to the backend and never receives storage credentials or uploads
directly to the bucket.

Grant the key `listFiles`, `readFiles`, `writeFiles`, and `deleteFiles` capabilities. The normal
application uses `readFiles`, `writeFiles`, and `deleteFiles`; `listFiles` is used by the explicit
storage integration check. Restrict the key to this bucket where possible. If the key is also
restricted to a filename prefix, set `BACKBLAZE_FILE_PREFIX` to that allowed prefix. Generated
object keys follow this layout:

```
<BACKBLAZE_FILE_PREFIX>/<posts|avatars|covers|messages>/<UUID>.<extension>
```

For example, an allowed prefix of `oku/media` produces keys such as
`oku/media/posts/<UUID>.jpg`. The bucket key's permitted filename prefix must cover the configured
prefix and generated folder paths. Leave `BACKBLAZE_FILE_PREFIX` unset only when the application
key is allowed to write at the bucket root.

To verify access after configuring the backend environment, run `npm run check:storage` from
`backend/`. It lists, uploads, downloads, and deletes one unique temporary object using the same
prefix and `posts/<UUID>.<extension>` path shape as production. The script only removes the object it
created. It is an explicit check and is not run during application startup. This change does not copy
or bulk-delete existing objects; transfer of existing media is a separate operation.

If you do not have a credential-specific Metered API key, use the ICE server array from
Metered's **Get credential → Show ICE Servers Array** panel instead. Put the TURN URLs in one
comma-separated Render variable and keep the username/password on Render:

```
METERED_TURN_URLS=turn:global.relay.metered.ca:80,turn:global.relay.metered.ca:80?transport=tcp,turn:global.relay.metered.ca:443,turns:global.relay.metered.ca:443?transport=tcp
METERED_TURN_USERNAME=<TURN username>
METERED_TURN_CREDENTIAL=<TURN password>
```

> Set `USE_MEMORY_DB=true` to skip MongoDB entirely and run against a throwaway in-memory database for local development.

```bash
npm run dev
```

The API runs on `http://localhost:5000`.

### Frontend setup

```bash
cd frontend
npm install
npm run dev
```

The app runs on `http://localhost:5173`. It reads the backend's base URL from `VITE_API_URL`
(set in `frontend/.env`); if unset, it falls back to `http://localhost:5000` for local dev.

WebRTC calls work on `localhost` during development and require HTTPS in production. The app
uses Google STUN servers by default and requests TURN ICE server credentials from the authenticated
backend when available. Configure `METERED_DOMAIN` and `METERED_API_KEY` on Render, not in the
frontend. This keeps the TURN provider key out of the Netlify build output.

### Using voice and video calls

1. Open a direct-message conversation with another user.
2. Select the phone icon for a voice call or the camera icon for a video call.
3. The recipient can accept or decline the incoming call.
4. During a call, use the controls to mute the microphone, disable the camera, or end the call.

Both users must grant microphone/camera access when prompted. The recipient must be online because
Socket.IO is used to exchange the WebRTC offer, answer, and ICE candidates. If the recipient is
offline or does not answer within 30 seconds, the call ends automatically.

## Deploying the frontend to Netlify

The repo root has a `netlify.toml` that points Netlify at the `frontend/` folder, builds it with
`npm run build`, and rewrites all routes to `index.html` (required for React Router's client-side
routing on refresh/deep links).

1. Connect the repo to Netlify — it will pick up `netlify.toml` automatically.
2. In Site settings → Environment variables, set `VITE_API_URL` to your deployed backend's URL
   (e.g. `https://your-backend-host.example.com`). The app accepts either this origin or the
   same URL with `/api` appended.
3. Deploy. The backend must be reachable from the public internet (its CORS is already open via
   `origin: '*'`) — a local `http://localhost:5000` backend will not work from a Netlify-hosted site.
4. Configure `METERED_DOMAIN` and `METERED_API_KEY` on Render using a TURN provider. Render's
   free web service can relay Socket.IO signaling, but it is not a TURN server; without TURN,
   calls can fail when the two browsers cannot establish a direct peer connection.

## Scripts

| Location   | Command                 | Description                                                |
| ---------- | ----------------------- | ---------------------------------------------------------- |
| `backend`  | `npm run dev`           | Start the API with nodemon (auto-restart)                  |
| `backend`  | `npm start`             | Start the API in production mode                           |
| `backend`  | `npm test`              | Run backend unit tests                                     |
| `backend`  | `npm run lint`          | Lint backend source and tests                              |
| `backend`  | `npm run format:check`  | Check formatting for changed project files                 |
| `backend`  | `npm run check:storage` | Verify Backblaze list, upload, download, and delete access |
| `frontend` | `npm run dev`           | Start the Vite dev server                                  |
| `frontend` | `npm run build`         | Production build                                           |
| `frontend` | `npm run lint`          | Lint with oxlint                                           |

## API Overview

All endpoints are mounted under `/api` and (aside from `auth/register` and `auth/login`) require a `Bearer` JWT.

| Base                 | Handles                                                                                |
| -------------------- | -------------------------------------------------------------------------------------- |
| `/api/auth`          | Register, login, current-session lookup                                                |
| `/api/users`         | Profiles, follow/unfollow, search, suggestions, **delete account** (`DELETE /account`) |
| `/api/posts`         | Feed, explore, create/delete, likes, comments                                          |
| `/api/messages`      | Conversations, send/delete messages                                                    |
| `/api/notifications` | List and mark-as-read                                                                  |
| `/api/push`          | VAPID public key lookup, push subscription & unsubscription                            |

Real-time events (likes/comments/follows/messages/typing/presence) are delivered over Socket.IO alongside the REST API.
WebRTC signaling uses `callUser`, `answerCall`, `iceCandidate`, `rejectCall`, and `endCall`; the
backend relays signaling only, while audio/video stays peer-to-peer or uses the configured TURN
relay.
