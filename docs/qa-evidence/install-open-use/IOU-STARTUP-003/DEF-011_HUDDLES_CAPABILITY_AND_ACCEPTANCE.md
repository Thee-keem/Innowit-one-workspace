# DEF-011 / REC-011 - Huddles Capability and Acceptance Record

**Milestone:** IOU-STARTUP-003
**Workstream:** G (independent capability investigation, read-only)
**Requirement:** DEF-011 (Huddles honesty) / REC-011 (Real-time Huddles infrastructure)
**Repository:** `C:\Users\thee-keem\Projects\Innowit-one-workspace` at `7a6782a`
**Date:** 2026-12-10
**Nature of work:** read-only inspection of application source, build configuration, and host environment. No application source was edited. No service was procured. No commit or push was performed.

---

## 1. Assertion

This record must establish exactly one of two branches:

**PASS branch (not met):** two or more real clients establish a genuine Huddle session against a shared backend, with verified participant state derived from server events and working audio/video media flowing between them.

**Blocked branch (met, selected):** Huddles cannot carry a real session in this build. The record therefore identifies the exact missing infrastructure, dependency and configuration, and documents why real collaboration remains blocked.

Simulated participants, seeded roster entries, toggled-but-inert controls, or any claim of media that is not backed by a live `MediaStreamTrack` **cannot** satisfy PASS.

**Result: the blocked branch applies. See Section 5 (Verdict).**

---

## 2. Verification procedure

Everything below was performed in this session, read-only. `rg` is not installed on this host, so content searches used the agent grep tool (ripgrep engine) and PowerShell `Select-String`.

### 2.1 Source inventory

| Step | Action | Result |
|---|---|---|
| 1 | Searched the whole tree for `huddle` (case-insensitive) | 200+ hits; all application hits are in the Huddles UI, seed data, types, Prisma enum, or documentation. No media service, no media client. |
| 2 | Searched `src/` for `getUserMedia`, `RTCPeerConnection`, `MediaStream`, `peerjs`, `livekit`, `mediasoup`, `janus` | **4 matches, all inside `CollaborationViewRealTime.tsx` and all self-referential** (the file's own interface and export at lines 48, 58, 64, 604). There is no call to any WebRTC API anywhere in the application source. |
| 3 | Read `src/components/collaboration/HuddleModal.tsx` in full | Offline notes panel; three media buttons carry `disabled`; no `onClick`; no media code. |
| 4 | Read `src/components/views/CollaborationView.tsx` (route-reachable view) | Huddle launcher opens the modal; huddle notes persist to `localStorage`; no socket usage in the Huddle path. |
| 5 | Confirmed which collaboration view the app actually routes | `src/App.tsx:20` imports `CollaborationView`; `src/App.tsx:1587` renders it. `CollaborationViewRealTime` is imported nowhere in `src/`. |
| 6 | Read `src/modules/collaboration/store.ts` | State (including `huddle`) loads from / saves to `localStorage` under `innowit_collaboration_v2`; falls back to seed constants. |
| 7 | Read `src/data/collaborationSeed.ts` around the seeded huddle | Seed huddle is `isActive: false`, all participant media flags `false`. |
| 8 | Read `src/types/index.ts` Huddle types | Local UI types only: no track, stream, room token or SFU handle fields. |

### 2.2 Transport and signaling inventory

| Step | Action | Result |
|---|---|---|
| 9 | Read `server/routes/meetings.ts` in full | CRUD plus join/leave/end with Prisma persistence. Join returns a **hardcoded placeholder** TURN entry (`turn:turn.example.com:3478`, user/pass `user`/`pass`) and a placeholder SFU URL. |
| 10 | Read `server/services/realtime/RealtimeGateway.ts` in full | Socket.IO gateway on the existing HTTP server. Registers `meeting.join`, `meeting.leave`, `meeting.signal`. `meeting.signal` is a blind forward to `user:<toUserId>` with no meeting-membership or room validation. |
| 11 | Read `src/services/realtime/SocketClient.ts` in full | Client can **emit** `meeting.join` / `meeting.leave` / `meeting.signal`. The forwarded inbound event list does **not** include `meeting.signal`; only `meeting.participant.joined`, `meeting.participant.left`, `meeting.ended` are listened for. |
| 12 | Grepped `src/` for `meetingJoin`, `meetingSignal`, `meeting.signal` usages | **Zero call sites.** No view, hook, or component ever calls the meeting client API. The signaling primitives are dead code from the UI's perspective. |

### 2.3 Dependency, packaging and desktop transport inventory

| Step | Action | Result |
|---|---|---|
| 13 | Read `package.json` | Only `socket.io` / `socket.io-client` 4.8.4 for realtime. No WebRTC wrapper, no SFU client, no TURN client, no `peerjs`, `livekit-client`, `mediasoup-client`, `janus`, `simple-peer`, `@daily-co/*` or `twilio-video`. |
| 14 | Read `src-tauri/tauri.conf.json` | CSP line 28: `connect-src 'self' http://ipc.localhost ipc://localhost http://127.0.0.1:* ws://127.0.0.1:*`. No `media-src`, no `wss:`, no LAN or internet origins. |
| 15 | Read `src-tauri/capabilities/default.json` | Least-privilege capability set. No camera or microphone capability, no media permission surface. |
| 16 | Read `src-tauri/Cargo.toml` | Tauri 2 with plugins for fs, shell, http, notification, store, etc. No media or WebRTC crate. |
| 17 | Read `src-tauri/src/config.rs`, `lifecycle.rs`, `sidecar.rs` | Each desktop launch allocates a **dynamic** API port in 3100-3200 and a dynamic PostgreSQL port in 54320-54330, then spawns its own Postgres and its own Express backend bound to `127.0.0.1`. |
| 18 | Read `src/services/api/apiClient.ts` and `src/bootstrap.ts` | Base URL comes from `VITE_API_URL` or the Tauri `backend-ready` event / `get_backend_config`, i.e. that instance's own local sidecar. |
| 19 | Ran `Get-PnpDevice -Class Camera,Image` on this host | **Empty.** No camera device is present on this machine. |
| 20 | Ran `Get-PnpDevice -Class AudioEndpoint,Media -Status OK` | Audio endpoints present (Realtek Audio, Intel Display Audio, TECNO Buds 3 hands-free). Audio capture/playback hardware exists; video capture hardware does not. |
| 21 | Checked for an installed build at `C:\Program Files\Innowit One` | Not present at that path on this host, so no live two-client run was possible here. |

### 2.4 What was deliberately not done

- No application source, configuration, migration, Prisma schema, CSP or capability file was modified.
- No `npm install` of any WebRTC, SFU or TURN package.
- No service account, API key, TURN credential, TLS certificate or cloud resource was created.
- No test that would write to a production database was run. No database was touched.
- No git commit, tag or push.

---

## 3. Observed result

### 3.1 The shipped Huddle surface is a local notes scratchpad

`HuddleModal.tsx` is explicitly and correctly scoped as an offline panel:

- `src/components/collaboration/HuddleModal.tsx:14-15` defines the reason string: no real-time media service (SFU/TURN + signaling) is provisioned in this build.
- `HuddleModal.tsx:17-24` documents the intent: no SFU, no TURN, no signaling service, so the panel "cannot carry audio, video or screen share".
- `HuddleModal.tsx:50-52` renders an `OFFLINE` badge in the header.
- `HuddleModal.tsx:69-80` renders the honest unavailability notice, stating no call is joined and no media is transmitted.
- `HuddleModal.tsx:84-102` labels the roster "Participants (not connected)" and renders seeded names.
- `HuddleModal.tsx:110-119` provides an editable notes textarea and states the notes are not shared with other users.
- `HuddleModal.tsx:130-156` renders mic, camera and screen-share buttons with `disabled`, `aria-disabled="true"`, a title explaining the reason, and no `onClick` handler. They are inert by construction.
- `HuddleModal.tsx:168` renders the footer text "media disabled".

The route-reachable collaboration view matches that scope:

- `src/components/views/CollaborationView.tsx:352-364` renders the launcher labelled `Huddle (unavailable)` with an explanatory tooltip.
- `src/components/views/CollaborationView.tsx:309-318` persists huddle notes into the local collaboration state.
- `src/components/views/CollaborationView.tsx:673-679` mounts `HuddleModal` with `collabState.huddle`.
- `src/components/views/CollaborationView.tsx:347-349` and `:511-522`, `:580-585` repeat the unavailability wording in the page subtitle and status strips.

State is device-local, not network-shared:

- `src/modules/collaboration/store.ts:18` storage key `innowit_collaboration_v2`.
- `src/modules/collaboration/store.ts:29-52` loads from `localStorage`, falling back to seed constants.
- `src/modules/collaboration/store.ts:54-61` writes back to `localStorage`.

Seed data is seeded, not live:

- `src/data/collaborationSeed.ts:390-439` defines `SEED_HUDDLE_SESSION` with `isActive: false` and four seeded demo users whose `isSpeaking`, `isVideoOn`, `isSharingScreen` are all `false`.

The modal currently renders those four seeded names under the heading "Participants (not connected)". They are not connected to anything. This is honest only because of the explicit `OFFLINE` badge, the "not connected" heading, and every media flag being false. Any future change that removes those disclaimers without a real roster would recreate DEF-011.

### 3.2 Signaling primitives exist but are unused and media-free

The server does have room and relay scaffolding:

- `server/services/realtime/RealtimeGateway.ts:122-124` registers `handleMeetingJoin`, `handleMeetingLeave`, `handleMeetingSignal`.
- `RealtimeGateway.ts:778-868` implements `meeting.join`: verifies org and participation, upserts `MeetingParticipant`, sets meeting `ACTIVE`, joins `meeting:<id>`, broadcasts `meeting.participant.joined`, and returns "credentials".
- `RealtimeGateway.ts:851-859` returns **placeholder** credentials: `turn:turn.example.com:3478` with `user`/`pass`, and `process.env.MEETING_SFU_URL || 'wss://sfu.example.com'`. No environment file in the repository defines `MEETING_SFU_URL`.
- `RealtimeGateway.ts:830-843` broadcasts participant state with `isMuted: false`, `isVideoOn: true`, `isSpeaking: false`, `isSharingScreen: false` hardcoded. No client ever consumes or reconciles these flags, and they are not derived from tracks.
- `RealtimeGateway.ts:898-910` implements `meeting.signal` as a blind relay to `user:<toUserId>`. It does not verify the sender is in the meeting, does not verify the recipient is in the meeting, and does not scope the relay to the meeting room.
- `server/routes/meetings.ts:213-221` duplicates the same placeholder TURN/SFU credentials on the REST join path.

On the client side those primitives are unreachable:

- `src/services/realtime/SocketClient.ts:50-53` declares meeting event types but omits an inbound `meeting.signal` type.
- `SocketClient.ts:317-331` forwards a fixed event list; `meeting.signal` is absent, so an inbound signal is never dispatched to any handler.
- `SocketClient.ts:503-514` exposes `meetingJoin`, `meetingLeave` and a `meetingSignal` emitter.
- A grep across `src/**/*.ts` and `src/**/*.tsx` for `meetingJoin`, `meetingSignal`, `meeting.signal` returns **no call sites**.

So the application today has: a working Socket.IO connection, working room join/leave bookkeeping in Postgres, a forward-only relay with no client listener, and no media plane whatsoever.

### 3.3 No media path exists

Evidence that media is absent, not merely disabled in the UI:

1. No WebRTC API is referenced anywhere in `src/` (Section 2.1, step 2).
2. No media dependency is declared in `package.json:34-58`.
3. No camera or microphone permission is expressed in `src-tauri/capabilities/default.json` or `tauri.conf.json`.
4. The only populated "SFU" and "TURN" values in the codebase are the `example.com` placeholders at `RealtimeGateway.ts:855-858` and `meetings.ts:217-220`.
5. Host inspection found no camera device, so the video half of the acceptance test is not even physically performable on this machine without external hardware.

### 3.4 The desktop topology blocks two-client collaboration before media is considered

This is the second, independent blocker and it is architectural rather than a missing dependency:

- `src-tauri/src/config.rs:13-27` defines `api_port: 0` and `postgres_port: 0`, i.e. dynamic allocation.
- `src-tauri/src/lifecycle.rs:99-110` allocates a free API port in 3100-3200 and a free PostgreSQL port in 54320-54330 per launch.
- `src-tauri/src/sidecar.rs:338-390` starts its own PostgreSQL on `127.0.0.1`.
- `src-tauri/src/sidecar.rs:659-726` starts its own Express backend bound to `127.0.0.1` and sets `PUBLIC_API_URL` / `ws_url` to that instance's port (`sidecar.rs:670-675`, `:809`).
- `src/bootstrap.ts:16-28` and `src/services/api/apiClient.ts:3-23` point the frontend at that instance's own sidecar.

Consequence: two installed desktop clients are two isolated deployments with two separate databases and two separate backends. They do not share channels, meetings, or presence. Pointing both at one shared backend would require:

- running one backend on a shared interface (`HOST=0.0.0.0` in `server/index.ts:39`, `:332`), and
- widening `tauri.conf.json:28` `connect-src`, because the current policy permits only `'self'`, `ipc.localhost`, and `127.0.0.1` / `ws://127.0.0.1:*`. A LAN or remote origin such as `http://192.168.1.10:3001` or `wss://host` is **not** allowed by the current CSP.

Tauri's own origin on Windows is `http://tauri.localhost`, which Chromium treats as a potentially trustworthy origin, so `getUserMedia` would not be blocked by the secure-context rule. What is not established is whether WebView2 grants the camera/microphone permission request: Tauri v2 core exposes no media permission API, and WebView2 requires the host to handle `PermissionRequested`. That must be probed at runtime, and no probe was possible here because no installed build was present and no camera exists.

---

## 4. Evidence references

### 4.1 Huddles UI and state

| File | Lines | What it shows |
|---|---|---|
| `src/components/collaboration/HuddleModal.tsx` | 14-15 | Unavailability reason constant naming SFU/TURN/signaling as missing |
| `src/components/collaboration/HuddleModal.tsx` | 17-24 | Design comment: no SFU, no TURN, no signaling; cannot carry media |
| `src/components/collaboration/HuddleModal.tsx` | 33 | Early return when closed; no connection lifecycle |
| `src/components/collaboration/HuddleModal.tsx` | 40-41 | Disabled control styling, explicitly non-interactive |
| `src/components/collaboration/HuddleModal.tsx` | 50-52 | `OFFLINE` badge |
| `src/components/collaboration/HuddleModal.tsx` | 69-80 | Honest unavailability notice |
| `src/components/collaboration/HuddleModal.tsx` | 84-102 | "Participants (not connected)" from seeded array |
| `src/components/collaboration/HuddleModal.tsx` | 110-119 | Local-only notes textarea |
| `src/components/collaboration/HuddleModal.tsx` | 130-156 | Three disabled media buttons, no handlers |
| `src/components/collaboration/HuddleModal.tsx` | 168 | "media disabled" footer |
| `src/components/views/CollaborationView.tsx` | 103 | `isHuddleOpen` local state |
| `src/components/views/CollaborationView.tsx` | 309-318 | Notes written to local collaboration state |
| `src/components/views/CollaborationView.tsx` | 347-349 | Subtitle: offline huddle notes, media unavailable |
| `src/components/views/CollaborationView.tsx` | 352-364 | Launcher labelled `Huddle (unavailable)` |
| `src/components/views/CollaborationView.tsx` | 511-522, 580-585 | Status strips restating unavailability |
| `src/components/views/CollaborationView.tsx` | 673-679 | Modal mount with `collabState.huddle` |
| `src/components/views/CollaborationViewRealTime.tsx` | 101, 243-247, 584-597 | Equivalent offline wiring; file is not imported by the routed app |
| `src/App.tsx` | 20, 1587 | `CollaborationView` is the routed collaboration screen |
| `src/modules/collaboration/store.ts` | 18, 29-52, 54-61 | `localStorage` persistence with seed fallback |
| `src/data/collaborationSeed.ts` | 390-439 | Seeded huddle: `isActive: false`, all media flags false |
| `src/types/index.ts` | 393-411 | `HuddleParticipant` / `HuddleSessionRecord`; no track or room token fields |

### 4.2 Server signaling and (placeholder) media credentials

| File | Lines | What it shows |
|---|---|---|
| `server/services/realtime/RealtimeGateway.ts` | 122-124 | Meeting handlers registered on connect |
| `server/services/realtime/RealtimeGateway.ts` | 778-868 | `meeting.join` membership checks, roster upsert, room join, broadcast |
| `server/services/realtime/RealtimeGateway.ts` | 830-843 | Participant media flags hardcoded, not derived from tracks |
| `server/services/realtime/RealtimeGateway.ts` | 851-859 | Placeholder TURN and `wss://sfu.example.com` |
| `server/services/realtime/RealtimeGateway.ts` | 870-896 | `meeting.leave` bookkeeping and broadcast |
| `server/services/realtime/RealtimeGateway.ts` | 898-910 | Blind `meeting.signal` relay, no membership validation |
| `server/routes/meetings.ts` | 167-224 | REST join, roster upsert, status transition |
| `server/routes/meetings.ts` | 213-221 | Duplicate placeholder TURN/SFU credentials |

### 4.3 Client transport

| File | Lines | What it shows |
|---|---|---|
| `src/services/realtime/SocketClient.ts` | 50-53 | Meeting events typed; no inbound `meeting.signal` |
| `src/services/realtime/SocketClient.ts` | 317-331 | Forwarded event list excludes `meeting.signal` |
| `src/services/realtime/SocketClient.ts` | 503-514 | Emit-only meeting API |
| `src/services/realtime/SocketClient.ts` | 539 | Singleton export |

### 4.4 Dependencies, packaging, topology

| File | Lines | What it shows |
|---|---|---|
| `package.json` | 34-58 | No WebRTC / SFU / TURN / peer dependency |
| `package.json` | 55, 77 | `socket.io` and `socket.io-client` 4.8.4 only |
| `src-tauri/tauri.conf.json` | 28 | CSP allows `http://127.0.0.1:*` and `ws://127.0.0.1:*` only; no `wss:`, no LAN origin, no `media-src` |
| `src-tauri/tauri.conf.json` | 47-53 | Bundled backend sidecar and bundled PostgreSQL resources |
| `src-tauri/capabilities/default.json` | full | No camera or microphone capability |
| `src-tauri/Cargo.toml` | full | Tauri 2 plugin set; no media or WebRTC crate |
| `src-tauri/src/config.rs` | 13-27, 126-149 | Dynamic ports; `0` means allocate at launch |
| `src-tauri/src/lifecycle.rs` | 99-110, 176-182 | Dynamic port allocation and `backend-ready` emit |
| `src-tauri/src/sidecar.rs` | 338-390 | Per-instance PostgreSQL on `127.0.0.1` |
| `src-tauri/src/sidecar.rs` | 659-726, 803-809 | Per-instance Express backend on `127.0.0.1` dynamic port |
| `src/bootstrap.ts` | 14-37 | Frontend adopts its own sidecar URL from `backend-ready` |
| `src/services/api/apiClient.ts` | 3-29 | Base URL resolution, `setApiBaseUrl` |
| `server/index.ts` | 39-62, 288, 332 | Express + Socket.IO server, `PORT`, `HOST`, CORS origins |
| `server/config/security.ts` | 26-56 | API-side CSP construction; adds frontend and ws origins derived from the configured URL |

### 4.5 Host environment probes

| Probe | Result |
|---|---|
| `Get-PnpDevice -Class Camera,Image` | No camera device enumerated |
| `Get-PnpDevice -Class AudioEndpoint,Media -Status OK` | Realtek Audio, Intel Display Audio, TECNO Buds 3 hands-free present |
| `C:\Program Files\Innowit One` | Not present, so no installed two-client run on this host |

---

## 5. Verdict

**BLOCKED.**

Not PARTIAL: there is no partial media path to credit. There is no `RTCPeerConnection`, no `getUserMedia`, no media dependency, no media permission surface, no reachable signaling receive path, and no shared backend topology for two clients.

Not FAIL: the current build does not claim a working call. The DEF-011 remediation is intact and honest. The feature is visibly unavailable, and that unavailability is accurate.

The blocker is a **missing media plane plus a missing two-client transport topology**, specifically:

1. **No signaling receive path.** The server relays `meeting.signal` (`RealtimeGateway.ts:898-910`) but no client listens for it (`SocketClient.ts:317-331`) and no component calls the meeting client API at all.
2. **No media client.** Zero WebRTC code in the application, zero WebRTC, SFU or TURN dependency in `package.json`.
3. **No media service.** No SFU, no TURN server, no STUN configuration. The only TURN and SFU values in the repository are `turn.example.com` and `sfu.example.com` placeholders (`RealtimeGateway.ts:855-858`, `meetings.ts:217-220`).
4. **No media capture permission surface.** Nothing in `src-tauri/capabilities/default.json` or `tauri.conf.json` enables camera or microphone; WebView2 `PermissionRequested` handling is unproven.
5. **No shared backend for two clients.** Each installed client spawns its own PostgreSQL and its own backend on a dynamic localhost port (`lifecycle.rs:99-110`, `sidecar.rs:338-390`, `:659-726`). The CSP (`tauri.conf.json:28`) permits only loopback origins, so a shared LAN or remote backend cannot be reached without a CSP change.
6. **No camera hardware on this host.** Video acceptance is physically impossible here without external hardware; audio hardware exists.

### 5.1 Explicit non-fabrication statement

- **No paid service was procured.** No SFU, TURN, STUN, LiveKit, Daily, Twilio, Cloudflare Calls, Metered, Agora or any other media service, subscription, trial, credential or TLS certificate was created, purchased or activated during this investigation. No account was signed up.
- **No participant or media was fabricated.** This record does not claim a joined call, a connected participant, a transmitted track, a bitrate, a latency figure, or a presence state. The four names in `collaborationSeed.ts:390-439` are repository seed constants and are rendered only under an `OFFLINE` badge and a "Participants (not connected)" heading with all media flags false. They are not evidence of a session.
- **No application source was modified.** This record is the only artifact produced.
- **No database was touched.** No production read or write was performed against any live database.

---

## 6. Feasibility matrix

Cost figures are indicative ranges from public pricing and vendor documentation, included for planning only. Nothing was purchased, so no figure is a commitment or a verified invoice.

| Option | What it needs | Credentials | Cost range | Can it pass the two-client + media gate in this environment? |
|---|---|---|---|---|
| **A. Local peer-to-peer WebRTC over the existing Socket.IO signaling** | Client-side `RTCPeerConnection` offer/answer/ICE exchange over `meeting.signal`; inbound signal listener added to `SocketClient.ts`; gateway relay scoped to meeting membership; WebView2 camera/mic permission handling in Rust; a shared backend reachable by both clients; CSP `connect-src` widened if the backend is not loopback; camera hardware for the video half | None for loopback or LAN host candidates. No TURN secret needed if both peers are on the same LAN. No STUN secret needed (public STUN is unauthenticated). | Software: $0 (browser APIs are built into WebView2). Infrastructure: $0 for loopback or LAN. Engineering: roughly 3 to 7 days for 1:1 plus the topology work. | **Not today.** Fails on four counts: zero peer-connection code, no inbound signal listener, per-instance isolated backends, and no camera on this host. It is the cheapest path and the only one with no recurring cost, but it requires the G1 to G4 steps below. On LAN with no camera it could pass **audio only**; full audio plus video needs hardware. |
| **B. Self-hosted SFU (mediasoup or LiveKit self-hosted)** | A long-running media server process; UDP port range; TLS certificate if the endpoint is not loopback; token or room auth; client SFU SDK dependency; bundling and lifecycle management inside the Tauri sidecar; CPU and codec budget per concurrent room | TLS key and certificate (Let's Encrypt is free), an API key/secret you generate yourself, and a TURN secret if you also run coturn | Software: $0 licence (mediasoup BSD, LiveKit Apache 2.0). Hosting: $0 if co-located on the user machine, roughly $10 to $40 per month for a small VPS if remote. TLS: $0 via Let's Encrypt. Engineering: roughly 2 to 4 weeks including packaging, permissions and the two-client test. | **Not today, and heavier than the requirement.** Would pass only after the same topology, CSP and media-permission gates as option A are closed, plus SFU packaging. Appropriate for many-to-many or larger rooms, not for proving 1:1 media. |
| **C. Managed SFU or TURN service** | Vendor account and project; API key and secret; a `wss://` endpoint added to the CSP `connect-src`; time-limited TURN credentials for the relay path (the current placeholder shape at `RealtimeGateway.ts:855-858` is already the right contract); egress and participant-minute budget | Vendor API key and secret, project URL, TURN username/credential (typically HMAC, short TTL) | Typical free tiers are in the range of thousands of participant-minutes per month (for example a few thousand minutes on a managed SFU free tier, and tens of gigabytes on a managed TURN free tier); paid tiers commonly start around $0.50 to $1.50 per 1,000 participant-minutes or roughly $0.40 per GB relayed. Treat all figures as indicative and re-verify before budgeting. | **Not today, and it would first require procurement authorization, which this task explicitly forbids.** Even with a vendor account it would still need the inbound signal listener, peer-connection code, CSP `wss:` widening, WebView2 media permission handling, and camera hardware. |

Summary: option A is the smallest genuinely usable path and the only one with no recurring cost. None of the three can pass today, and all three share the same four prerequisites (signaling receive path, media client, media permission surface, shared backend topology).

---

## 7. The exact acceptance gate that remains

**Gate HUD-1 (two real clients, real media):**

> Two distinct authenticated client sessions, backed by one shared backend and one shared database, join the same `Meeting` record. Each client renders the other's participant state from server-originated events, not from seed constants. Each client receives the other's live audio track, and the video track where capture hardware exists, evidenced by a remote `MediaStreamTrack` with `readyState === 'live'` and a non-zero audio level measured from the received stream. Every rendered participant corresponds to a `MeetingParticipant` row with `leftAt = null`. No seeded or placeholder participant appears as connected, and no media claim is rendered unless a received track exists.

This gate cannot be satisfied by UI changes, by enabling the three disabled buttons, or by any amount of local state. It is currently unmet, and the verdict is BLOCKED.

---

## 8. Step-by-step plan to close the gate

Ordered so that each step is independently verifiable and none requires a paid service.

### G1. Establish a single shared backend for two clients (topology)

1. Run one backend instance from `server/index.ts` with `PORT=3001` and `HOST=0.0.0.0`, against a single PostgreSQL database.
2. Point both clients at that backend. In desktop builds, supply the URL via `VITE_API_URL` or the `backend-ready` contract (`bootstrap.ts:14-37`), and disable per-instance sidecar startup for that mode, or run the shared backend as the only backend.
3. Widen the desktop CSP at `src-tauri/tauri.conf.json:28` `connect-src` to include exactly the shared origin, for example `http://192.168.x.x:3001` and the matching `ws://` origin, plus `wss://` if TLS is used. Keep `'self'` and the loopback entries.
4. Verify: two clients authenticate against the same backend, see the same channel list, and both appear in `PresenceSession` for the same organization.

### G2. Make the signaling path bidirectional and safe

1. Add `'meeting.signal'` to the forwarded event list in `src/services/realtime/SocketClient.ts:317-331`, and add the corresponding inbound type near `SocketClient.ts:50-53` with a handler registration API.
2. In `RealtimeGateway.ts:898-910`, validate before forwarding: the sender must be a `MeetingParticipant` with `leftAt = null` for that `meetingId`, and the target must be in the same meeting and the same organization. Reject otherwise with `safeAck`.
3. Verify: a two-client test exchanges an arbitrary payload both ways through `meeting.signal`, with rejection proven for a non-participant sender.

### G3. Resolve media capture permission in the packaged app

1. Probe `navigator.mediaDevices.getUserMedia({ audio: true })` inside the packaged app under `http://tauri.localhost`. Record the exact outcome with a screenshot and the console message.
2. If permission is denied or absent, add host-side handling for WebView2 `PermissionRequested` in `src-tauri`, granting camera and microphone only for the app origin. Add the minimum capability entry if one is required.
3. Verify: `getUserMedia` resolves and a local `MediaStream` with one live audio track is observable in the app. This step alone does not satisfy the gate.

### G4. Implement the peer connection (option A)

1. Add a small `HuddleSession` module: `RTCPeerConnection` per remote participant, `addTrack` for local audio (and video when a device exists), offer/answer and ICE candidates serialized over `meeting.signal`.
2. Handle the perfect-negotiation pattern or a deterministic host-first ordering to avoid glare in a 1:1 room.
3. Attach remote tracks to `srcObject` on media elements inside the Huddle panel, replacing the disabled control bar only when a real track exists.
4. Add TURN only if a NAT-traversal test fails. Until then, rely on host candidates for loopback and LAN, which cost nothing.
5. Verify: remote `MediaStreamTrack` present with `readyState === 'live'`, and audio level above zero measured with an `AnalyserNode` on the received track.

### G5. Replace seeded roster with server truth

1. Drive the Huddle roster from `meeting.participant.joined` / `meeting.participant.left` events and from `GET /api/meetings/:id`.
2. Stop rendering `SEED_HUDDLE_SESSION` participants in the Huddle panel. Keep the seed constant only for the empty or offline demonstration state, or remove it from the modal entirely.
3. Remove the hardcoded media-flag broadcast at `RealtimeGateway.ts:830-843` or derive those flags from actual track and mute state reported by clients.
4. Verify: a client with no joined participants shows an empty roster, not four names.

### G6. Remove the "unavailable" copy only after G1 to G5 pass

1. Keep `HuddleModal.tsx:69-80` and the `OFFLINE` badge until the acceptance evidence exists.
2. When it does, replace the disabled control bar with live mute, camera and screen-share controls wired to tracks, and update the launcher copy in `CollaborationView.tsx:352-364` and the status strips.
3. If any of G1 to G5 remains open, leave the current honest copy in place.

### G7. Execute and record the acceptance test

1. Two authenticated clients against the shared backend, same meeting, different users.
2. Capture: roster from both sides, `readyState` and track counts from both sides, audio level readings, and screenshots of each client showing the other's participant as connected.
3. Re-run with the camera path disabled to prove audio-only, and with a non-participant attempting to join to prove rejection.
4. Store the evidence in `docs/qa-evidence/install-open-use/` with the exact build identifier and commit hash.

### G8. Records and rollback

1. Update `docs/phases/phase-2/PHASE-2-BACKLOG.md` REC-011 from OPEN to CLOSED only when G7 passes, citing the evidence file.
2. Note the CSP and topology changes in the architecture document, since a shared backend changes the desktop deployment model.
3. Record a rollback: revert the CSP line, the capability entry, and the sidecar startup mode together.

### Effort and cost summary for the plan

- G1 and G2: roughly 1 to 2 days, $0.
- G3: roughly 0.5 to 1 day (probe first; the fix depends on the probe outcome), $0.
- G4: roughly 2 to 4 days, $0 for LAN or loopback. TURN only if traversal fails.
- G5 and G6: roughly 1 day, $0.
- G7 and G8: roughly 1 day, $0.
- Total: roughly 5 to 9 engineering days with no recurring infrastructure cost, provided the two clients are on the same LAN or the same machine and no NAT traversal is required. Managed options (Section 6, option C) are not required for this gate and are not authorized.

---

## 9. Sign-off

| Item | State |
|---|---|
| Assertion satisfied | Blocked branch selected, with named missing components |
| Two real clients with verified media | Not achieved, not claimed |
| Seeded participants presented as connected | No, they are labelled "not connected" under an `OFFLINE` badge |
| Paid service procured | No |
| Participant or media fabricated | No |
| Application source edited | No |
| Production database touched | No |
| Git commit or push performed | No |
| Artifact produced | This file only |

**Verdict: BLOCKED. Gate HUD-1 is open. Huddles does not pass.**
