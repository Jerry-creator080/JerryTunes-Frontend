# JerryTunes — Complete Project Audit

**Audit Date:** November 26, 2026  
**Frontend Repository:** `G:\JerryTunes-Frontend-sync` (`https://github.com/Jerry-creator080/JerryTunes-Frontend.git`)  
**Backend Repository:** `G:\New folder (2)\.gemini\antigravity-ide\scratch\JerryTunes\server` (`https://github.com/Jerry-creator080/JerryTunes-Backend.git`)  
**Production Backend Tested:** `http://129.225.70.239:3001`  
**References Studied:** `Ivorisnoob/Koda` (Android, Media3/ExoPlayer) and `Ivorisnoob/iKoda` (iOS, AVPlayer/SwiftUI) — studied architecturally without copying GPL-3.0 code.

---

## 1. Executive Summary & Root Cause of "Song Selected But No Audio"

Live probes against `http://129.225.70.239:3001` and deep inspection of `expo-audio` (`~58.0.12`), `AudioContext.tsx`, and `server/index.js` uncovered **three compounding causes** for the "Play changes to Pause, no audio heard" failure:

1. **Production VPS `/api/stream` Failing with HTTP 500 Bot Check:**
   - Every live request to `http://129.225.70.239:3001/api/stream` (tested on `lTRiuFIWV54`, `kfKP4o-bXzM`, `4NRXx6U8ABQ`, `BddP6PYo2gs`, `JGwWNGJdvx8`) returned `HTTP 500` from `yt-dlp`:
     `ERROR: [youtube] <id>: Sign in to confirm you're not a bot.`
   - `/api/search`, `/api/home`, `/api/artist`, `/api/album`, and `/api/lyrics` returned `HTTP 200`, which is why searching worked while selecting a track failed to stream.

2. **Server-Side `googlevideo.com` IP & Client Binding Architecture Flaw:**
   - Even when the backend is not bot-checked, YouTube embeds `ip=<resolver_ip>` and `c=<client>` in signed `googlevideo.com` URLs.
   - Resolving on the VPS (`129.225.70.239`) binds the stream URL to the VPS IP while the Android device plays from a different residential/mobile IP.
   - `server/index.js` did not return `headers` (`User-Agent`), causing `expo-audio`'s `OkHttpDataSource` to send default `okhttp/...` headers rather than the client User-Agent matching `c=`.
   - Live InnerTube probing confirmed `ANDROID_VR` and `IOS` streams can return `206` at byte `0-1023` but **`403` past ~1.1 MiB** (`probe end: 403`), whereas **`VISIONOS`** with a vetted `visitorData` token returned `206` at both start and last byte (`probe start: 206, probe end: 206`).

3. **Optimistic / Fake Playing UI State:**
   - Committed `HEAD` (`d4de415`) used `const isPlaying = status.playing || isResolving;` in `NowPlayingScreen.tsx`, swallowed non-OK `/api/stream` responses in `AudioContext.tsx`, and had no `playbackStatusUpdate` error handling.
   - Inside `expo-audio`'s native Android `AudioPlayer.kt` (lines 166–172), `playing` returns `intendedPlayingState` while `playbackState == STATE_BUFFERING` — meaning `status.playing` can report `true` before `ExoPlayer` reaches `STATE_READY` or plays audio.
   - `AudioContext.tsx` lacked an explicit player state machine (`idle | loading | buffering | ready | playing | paused | ended | error`).

---

## 2. Native Android Playback Evaluation (Media3 / ExoPlayer)

Inspection of `node_modules/expo-audio/android/src/main/java/expo/modules/audio/`:
- `expo-audio` (`~58.0.12`) **already** wraps Android **Media3 `ExoPlayer`** (`AudioPlayer.kt`) and **`MediaSessionService`** (`service/AudioControlsService.kt`) with:
  - `FOREGROUND_SERVICE_MEDIA_PLAYBACK` foreground service and persistent media notification.
  - Lock-screen metadata, artwork loading, and action controls (`Previous`, `Play/Pause`, `Next`, `Seek`).
  - Hardware/Bluetooth media button routing (`AudioMediaSessionCallback`).
  - `AudioFocusRequest` focus and interruption handling (`doNotMixPersistent` in `AudioModule.kt`).
  - `OkHttpDataSource.Factory` supporting per-request `headers` (`{ uri, headers }`).
- **Conclusion:** A custom Kotlin Media3 rewrite is unnecessary. Fixing stream resolution (device-side InnerTube + matching `User-Agent` headers + last-byte probe + 403 recovery) and gating the UI on `playbackState === 'ready' && status.playing` solves playback directly on top of `expo-audio`'s existing Media3 engine.

---

## 3. All Bugs Discovered Across Frontend, Gestures, Backend & Build

### Playback & Audio Engine
- **BUG-01 (Critical):** `AudioContext.tsx` relied solely on VPS `/api/stream` (currently returning HTTP 500) with no client-side InnerTube resolution, no `visitorData` management, and no last-byte `StreamProbe`.
- **BUG-02 (Critical):** `AudioContext.tsx` reported `isPlaying = status.playing` even during `STATE_BUFFERING` or before `STATE_READY`, displaying a Pause icon before audio played.
- **BUG-03:** `AudioContext.tsx` checked `track_${track.id}.mp3` without sanitizing IDs, whereas `OfflineContext.tsx` writes `track_${safeId}.mp3` (`replace(/[^a-zA-Z0-9_-]/g, '_')`).
- **BUG-04:** No automatic recovery on `403`/expired stream URLs or buffering stalls (`>18s`), and no playback session restoration across app restarts.
- **BUG-05:** `OfflineContext.downloadTrack` called VPS `/api/resolve-download` directly (failing with HTTP 500) instead of client-side InnerTube M4A resolution with backend fallback.

### Gestures & Swipes
- **BUG-06:** `NowPlayingScreen.tsx` queue lacked swipe-to-remove and drag-to-reorder gestures (only small up/down/delete icon buttons existed).
- **BUG-07:** `NowPlayingScreen.tsx` `handleUndo` inserted removed items into `queue` instead of restoring `playbackContext` + `queue`, placing removed context tracks at the wrong index.
- **BUG-08:** `MiniPlayer.tsx` horizontal `PanResponder` lacked capture-phase handling on Android `TouchableOpacity` and animated off-screen even when `hasNext` was false.
- **BUG-09:** `NowPlayingScreen.tsx` `panY` / `swipeX` did not reset on mount/focus and swiped left even when no next track existed.
- **BUG-10:** `VideoScreen.tsx` outer `TouchableOpacity` `onPressIn` triggered the 2X speed boost timer while tapping/dragging buttons and the seek slider in `controlsLayer`.

### Frontend Screens & Components
- **BUG-11 (Critical UI Bug):** `TrackOptionsSheet.tsx` + `ActionSheet.tsx`: tapping **"Add to Playlist"** called `setShowPlaylistPicker(true)` and then `ActionSheet` immediately called `onClose()` (`setSelectedTrack(null)`), unmounting `TrackOptionsSheet` before `PlaylistPickerModal` could appear.
- **BUG-12:** `HomeScreen.tsx` called `navigation.navigate('Library')` instead of `'LibraryTab' / 'LibraryMain'`, failing silently when tapping "Recently Played >" or "Downloaded Songs >".
- **BUG-13:** `HomeScreen.tsx` swallowed `/api/home` network errors with no loading indicator or Retry UI.
- **BUG-14:** `SearchScreen.tsx` instant-play button did not show buffering state, did not dismiss the keyboard on query selection, and lacked a Retry button on search errors.
- **BUG-15:** `LyricsView.tsx` re-fetched `/api/lyrics` unnecessarily when `duration` updated after initial render.
- **BUG-16:** `VideoScreen.tsx` read `videoPlayer.playing` and `videoPlayer.currentTime` without subscribing to `playingChange`, `timeUpdate`, `mutedChange`, or `statusChange` events.
- **BUG-17:** `SettingsScreen.tsx` `Linking.openURL('mailto:...')` and `ArtistScreen.tsx` `Share.share(...)` lacked `.catch()` error handling; `LibraryScreen.tsx` History view had no UI button to clear history despite `clearHistory` existing in `HistoryContext`.

### Backend (`server/index.js`)
- **BUG-18 (Critical):** `/api/stream` and `/api/resolve-download` depended solely on `yt-dlp` (`youtube-dl-exec`), failing on the VPS with bot checks and requiring Python 3.11+.
- **BUG-19:** `/api/search` relied solely on `play-dl`, which failed on `Parse Error: Header overflow` without `--max-http-header-size=80000` (observed live during testing).
- **BUG-20:** No `/api/proxy-stream` `Range`-capable proxy endpoint for web CORS / fallback streaming, unbounded `streamCache`, and no single-flight deduplication or external `fetch` timeouts.
- **BUG-21:** `server/test-suite.js` targeted wrong port `3000` instead of `3001` and did not verify actual audio bytes (`Range` fetch) or `/api/resolve-download`.
