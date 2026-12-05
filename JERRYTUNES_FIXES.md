# JerryTunes — Implemented Fixes & Architecture

**Updated:** November 26, 2026

---

## 1. Playback Architecture After Fixes

```
User taps track
  │
  ▼
AudioContext.playTrack() ──► state = 'loading' (Pause icon NOT shown)
  │
  ├─► 1. Local Offline Check (sanitized track_<safeId>.mp3 & legacy track_<id>.mp3)
  │
  └─► 2. src/services/youtubeStream.ts (on native Android/iOS)
        ├─► VisitorIdentity (AsyncStorage @JerryTunes_yt_visitor_data, 6h TTL)
        ├─► Primary: InnerTube VISIONOS (/youtubei/v1/player)
        │     └─► StreamProbe last-byte check (Range: bytes=<clen-1>-<clen-1>)
        │           if 403 -> replace visitorData & retry once
        ├─► Fallback 1: InnerTube ANDROID_VR / IOS
        └─► Fallback 2: Backend /api/stream (also primary on web)
  │
  ▼
player.replace({ uri, headers: { 'User-Agent': ... } }) -> player.play()
  │
  ├─► ExoPlayer STATE_BUFFERING ──► playerState = 'buffering' (spinner shown)
  │     └─► 18s stall watchdog -> 1-time cache invalidation + re-resolve
  ├─► ExoPlayer STATE_READY + playing ──► playerState = 'playing' (Pause icon shown!)
  │     └─► Prefetches next queue track + persists session position
  └─► ExoPlayer error (e.g. 403/expired) ──► 1-time visitorData refresh + re-resolve + seek back
```

---

## 2. Exact Files Changed & Created

### Frontend (`G:\JerryTunes-Frontend-sync`)
| File | Summary of Changes |
|---|---|
| `src/services/youtubeStream.ts` *(new)* | Client-side InnerTube stream resolver (`VISIONOS` primary, `ANDROID_VR` / `IOS` fallback, backend fallback), `VisitorIdentity` persistence & rotation, last-byte `StreamProbe`, `AudioQuality` selection (`normal`/`high`/`ultra`), `itunes_` query resolution, bounded expiry-aware cache, single-flight dedup, `prefetchAudioStream`, and `resolveVideoStream`. |
| `src/context/AudioContext.tsx` | Explicit `PlayerState` (`idle \| loading \| buffering \| ready \| playing \| paused \| ended \| error`), strict `isPlaying` (`playerState === 'playing'`), matching `User-Agent` headers passed to `player.replace()`, sanitized offline file lookup, 1-time 403/stall auto-recovery, `hasNext`/`hasPrevious`, `retryPlayback()`, queue snapshot undo helpers, and playback session persistence/restoration across app restarts. |
| `src/context/OfflineContext.tsx` | Updated `downloadTrack` (`mp3`) to resolve streams via `resolveAudioStream(..., { forDownload: true })` (M4A/AAC preference + headers) with backend fallback. |
| `src/components/QueueItemRow.tsx` *(new)* | Queue row with horizontal swipe-to-remove (red trash backdrop + haptic feedback) and dedicated 44dp drag-to-reorder handle (`PanResponder` + `Animated`) without conflicting with vertical `FlatList` scrolling. |
| `src/components/MiniPlayer.tsx` | Strict `playerState` / `isBuffering` / `isPlaying` handling, error state retry action, capture-phase horizontal `PanResponder` for reliable Android swipe-to-skip, `hasNext` boundary guard, and haptic feedback. |
| `src/screens/NowPlayingScreen.tsx` | Uses `QueueItemRow` for swipe-to-remove & drag-to-reorder, snapshot-based queue Undo restoration, visible error banner with Retry button, strict `isBuffering` vs `isPlaying` play button, `panY`/`swipeX` reset, and `hasNext` guard on artwork swipe. |
| `src/components/ActionSheet.tsx` | Added `keepOpen?: boolean` option flag so nested modals don't get unmounted on tap. |
| `src/components/TrackOptionsSheet.tsx` | Added `keepOpen: true` on "Add to Playlist" so `PlaylistPickerModal` stays mounted and opens properly. |
| `src/screens/HomeScreen.tsx` | Fixed broken `navigation.navigate('Library')` -> `navigation.navigate('LibraryTab', { screen: 'LibraryMain' })`; added loading and retry error UI when `/api/home` fails. |
| `src/screens/SearchScreen.tsx` | Added buffering indicator on instant-play button, `Keyboard.dismiss()` on query/track tap, and Retry button in error state. |
| `src/components/LyricsView.tsx` | Removed `duration` from fetch `useEffect` dependencies (via `durationRef`) to eliminate duplicate `/api/lyrics` requests. |
| `src/screens/VideoScreen.tsx` | Switched to `resolveVideoStream`, added reactive `videoPlayer` listeners (`playingChange`, `timeUpdate`, `mutedChange`, `statusChange`), and disabled 2X hold boost while `showsControls` is visible. |
| `src/screens/LibraryScreen.tsx` | Wired `clearHistory()` button in History subview header with confirmation dialog. |
| `src/screens/SettingsScreen.tsx` | Added `.catch()` fallback on `mailto:` link and aligned version display (`v1.0.0 (Expo SDK 58)`). |
| `src/screens/ArtistScreen.tsx` | Added `.catch()` guard on `Share.share()`. |

### Backend (`G:\New folder (2)\.gemini\antigravity-ide\scratch\JerryTunes\server`)
| File | Summary of Changes |
|---|---|
| `index.js` | InnerTube-first stream extraction (`VISIONOS` -> `ANDROID_VR` -> `IOS`) with `visitorData` management, last-byte `StreamProbe`, and `yt-dlp` fallback; `requireM4a` preference on `/api/resolve-download`; new `/api/proxy-stream` endpoint with HTTP `Range` (`206`) streaming; InnerTube WEB search fallback when `play-dl` fails (`Header overflow`); bounded `streamCache` (256 entries) + single-flight `inFlightStreams`; `AbortSignal.timeout` on upstream fetches; enriched `/api/health`. |
| `test-suite.js` | Updated to run on isolated test port `3099` and test `/api/health`, `/api/search` (2 queries), `/api/stream` + actual audio byte-range `206` verification on 2 tracks, `/api/resolve-download`, `/api/proxy-stream` (`206`), `/api/lyrics`, `/api/album`, and `/api/home`. |

---

## 3. Standalone Android Release APK Commands

No `expo-dev-client`, no Metro server, and no Expo Go are required in the release APK:
- `package.json` contains no `expo-dev-client`.
- `app.json` includes `expo-audio` (`enableBackgroundPlayback: true`, `recordAudioAndroid: false`), `./plugins/withCleartextTraffic` (`android:usesCleartextTraffic="true"`), and `./plugins/withReleaseSigning`.
- `AndroidManifest.xml` verified via `expo prebuild --platform android`: `EXPO_UPDATES_LAUNCH_WAIT_MS="0"`, `INTERNET`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, and `AudioControlsService` are all configured.

**Local Gradle Release APK (requires Android SDK + keystore properties/env vars):**
```powershell
cd G:\JerryTunes-Frontend-sync
npm ci --legacy-peer-deps
npx expo prebuild --platform android --clean
cd android
.\gradlew assembleRelease --no-daemon
# Output: android\app\build\outputs\apk\release\app-release.apk
```

**Codemagic CI Signed Release APK (`codemagic.yaml`):**
- Trigger workflow `android-apk` (`Android Release APK Build`) with environment group `keystore_credentials` (`CM_KEYSTORE`, `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD`).
- Artifact output: `android/app/build/outputs/apk/release/*.apk`.
