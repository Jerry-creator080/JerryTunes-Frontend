import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL, fetchWithTimeout, parseApiError } from '../config/api';
import type { AudioQuality } from '../context/AudioSettingsContext';

export interface ResolvedAudioStream {
  videoId: string;
  audioUrl: string;
  headers?: Record<string, string>;
  mimeType?: string;
  bitrate?: number;
  expiresAtMs: number;
  source: 'innertube_visionos' | 'innertube_android_vr' | 'innertube_ios' | 'backend';
  durationSec?: number;
}

export interface ResolvedVideoStream {
  videoId: string;
  videoUrl: string;
  audioUrl?: string | null;
  headers?: Record<string, string>;
  expiresAtMs: number;
  source: string;
}

interface InnerTubeClientConfig {
  id: string;
  name: string;
  version: string;
  userAgent: string;
  fields: Record<string, string | number>;
  sendsPlaybackNonce?: boolean;
  sourceKey: 'innertube_visionos' | 'innertube_android_vr' | 'innertube_ios';
}

// Public InnerTube web client key embedded in YouTube's public frontend.
const INNERTUBE_PUBLIC_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const WEB_CLIENT_VERSION = '2.20260903.01.00';
const WEB_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const VISITOR_STORAGE_KEY = '@JerryTunes_yt_visitor_data';
const VISITOR_TIME_KEY = '@JerryTunes_yt_visitor_at';
const VISITOR_VETTED_KEY = '@JerryTunes_yt_visitor_vetted';
const VISITOR_TTL_MS = 6 * 60 * 60 * 1000;
const MIN_PROBED_DURATION_SEC = 120;
const CACHE_EXPIRY_SAFETY_MS = 5 * 60 * 1000;
const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;

const VISIONOS_CLIENT: InnerTubeClientConfig = {
  id: '101',
  name: 'VISIONOS',
  version: '1.02',
  userAgent:
    'com.google.visionos.youtube/1.02(RealityDevice14,1; U; CPU visionOS 25_6_0 like Mac OS X; GB)',
  fields: {
    clientScreen: 'WATCH',
    platform: 'MOBILE',
    deviceMake: 'Apple',
    deviceModel: 'RealityDevice14,1',
    osName: 'visionOS',
    osVersion: '25.6.0.23O471',
  },
  sendsPlaybackNonce: true,
  sourceKey: 'innertube_visionos',
};

const ANDROID_CLIENT: InnerTubeClientConfig = {
  id: '3',
  name: 'ANDROID',
  version: '20.10.38',
  userAgent: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
  fields: {
    androidSdkVersion: 34,
    osName: 'Android',
    osVersion: '14',
  },
  sourceKey: 'innertube_android_vr',
};

const ANDROID_VR_CLIENT: InnerTubeClientConfig = {
  id: '28',
  name: 'ANDROID_VR',
  version: '1.65.10',
  userAgent:
    'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
  fields: {
    androidSdkVersion: 32,
    deviceMake: 'Oculus',
    deviceModel: 'Quest 3',
    osName: 'Android',
    osVersion: '12L',
  },
  sourceKey: 'innertube_android_vr',
};

const IOS_CLIENT: InnerTubeClientConfig = {
  id: '5',
  name: 'IOS',
  version: '21.02.3',
  userAgent:
    'com.google.ios.youtube/21.02.3 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)',
  fields: {
    deviceMake: 'Apple',
    deviceModel: 'iPhone16,2',
    osName: 'iPhone',
    osVersion: '18.1.0.22B83',
  },
  sourceKey: 'innertube_ios',
};

// Bounded visitorData state
let cachedVisitorData: string | null = null;
let cachedVisitorAt = 0;
let vettedVisitorData: string | null = null;
let mintInFlight: Promise<string | null> | null = null;
const replacementTimestamps: number[] = [];
const MAX_REPLACEMENTS_PER_WINDOW = 4;
const REPLACEMENT_WINDOW_MS = 10 * 60 * 1000;

// Bounded resolved stream cache & single-flight map
const streamCache = new Map<string, ResolvedAudioStream>();
const inFlightAudio = new Map<string, Promise<ResolvedAudioStream>>();
const MAX_STREAM_CACHE = 128;

function randomNonce(len: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function parseUrlExpiryMs(url: string): number {
  try {
    const match = url.match(/[?&]expire=(\d+)/);
    if (match && match[1]) {
      const expSec = Number(match[1]);
      if (!isNaN(expSec) && expSec > 0) {
        return expSec * 1000;
      }
    }
  } catch {
    // Ignore parse error
  }
  return Date.now() + DEFAULT_CACHE_TTL_MS;
}

function getQueryParam(url: string, key: string): string | null {
  const regex = new RegExp(`[?&]${key}=([^&#]*)`);
  const match = url.match(regex);
  return match ? decodeURIComponent(match[1]) : null;
}

async function mintVisitorData(signal?: AbortSignal): Promise<string | null> {
  if (mintInFlight) return mintInFlight;

  mintInFlight = (async () => {
    try {
      const res = await fetchWithTimeout(
        'https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false',
        {
          method: 'POST',
          timeout: 7000,
          signal,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': WEB_USER_AGENT,
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: 'WEB',
                clientVersion: WEB_CLIENT_VERSION,
                hl: 'en',
                gl: 'US',
              },
            },
          }),
        }
      );

      if (res.ok) {
        const json = await res.json();
        const raw = json?.responseContext?.visitorData;
        if (typeof raw === 'string' && raw.length > 0) {
          const clean = raw.replace(/%3D/gi, '=');
          cachedVisitorData = clean;
          cachedVisitorAt = Date.now();
          await Promise.all([
            AsyncStorage.setItem(VISITOR_STORAGE_KEY, clean),
            AsyncStorage.setItem(VISITOR_TIME_KEY, String(cachedVisitorAt)),
          ]).catch(() => {});
          return clean;
        }
      }
    } catch {
      // Fall through to bootstrap scrape
    }

    try {
      const htmlRes = await fetchWithTimeout('https://www.youtube.com/', {
        timeout: 9000,
        signal,
        headers: {
          'User-Agent': WEB_USER_AGENT,
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (htmlRes.ok) {
        const html = await htmlRes.text();
        const m = html.match(/"visitorData":"(.*?)"/);
        if (m && m[1]) {
          const clean = m[1].replace(/\\u003d/g, '=').replace(/\\u0026/g, '&');
          cachedVisitorData = clean;
          cachedVisitorAt = Date.now();
          await Promise.all([
            AsyncStorage.setItem(VISITOR_STORAGE_KEY, clean),
            AsyncStorage.setItem(VISITOR_TIME_KEY, String(cachedVisitorAt)),
          ]).catch(() => {});
          return clean;
        }
      }
    } catch {
      // Ignore
    }

    return cachedVisitorData;
  })();

  try {
    return await mintInFlight;
  } finally {
    mintInFlight = null;
  }
}

async function getVisitorData(signal?: AbortSignal): Promise<string | null> {
  const now = Date.now();
  if (cachedVisitorData && now - cachedVisitorAt >= 0 && now - cachedVisitorAt < VISITOR_TTL_MS) {
    return cachedVisitorData;
  }

  try {
    const [stored, storedAt, storedVetted] = await Promise.all([
      AsyncStorage.getItem(VISITOR_STORAGE_KEY),
      AsyncStorage.getItem(VISITOR_TIME_KEY),
      AsyncStorage.getItem(VISITOR_VETTED_KEY),
    ]);
    if (storedVetted) vettedVisitorData = storedVetted;
    const at = storedAt ? Number(storedAt) : 0;
    if (stored && at > 0 && now - at >= 0 && now - at < VISITOR_TTL_MS) {
      cachedVisitorData = stored;
      cachedVisitorAt = at;
      return stored;
    }
  } catch {
    // Ignore storage read errors
  }

  return mintVisitorData(signal);
}

export async function replaceVisitorData(refusedToken?: string | null, signal?: AbortSignal): Promise<string | null> {
  if (refusedToken && cachedVisitorData && cachedVisitorData !== refusedToken) {
    return cachedVisitorData;
  }
  const now = Date.now();
  while (replacementTimestamps.length > 0 && now - replacementTimestamps[0] > REPLACEMENT_WINDOW_MS) {
    replacementTimestamps.shift();
  }
  if (refusedToken && replacementTimestamps.length >= MAX_REPLACEMENTS_PER_WINDOW) {
    return null;
  }
  if (refusedToken) replacementTimestamps.push(now);

  cachedVisitorData = null;
  cachedVisitorAt = 0;
  vettedVisitorData = null;
  await Promise.all([
    AsyncStorage.removeItem(VISITOR_STORAGE_KEY),
    AsyncStorage.removeItem(VISITOR_TIME_KEY),
    AsyncStorage.removeItem(VISITOR_VETTED_KEY),
  ]).catch(() => {});

  return mintVisitorData(signal);
}

async function markTokenVetted(token: string) {
  vettedVisitorData = token;
  await AsyncStorage.setItem(VISITOR_VETTED_KEY, token).catch(() => {});
}

async function probeLastByte(
  url: string,
  userAgent: string,
  signal?: AbortSignal,
  requireCompleteForDownload: boolean = false
): Promise<boolean | null> {
  const clenStr = getQueryParam(url, 'clen');
  const durStr = getQueryParam(url, 'dur');
  const clen = clenStr ? Number(clenStr) : 0;
  const dur = durStr ? Number(durStr) : 0;
  const minDur = requireCompleteForDownload ? 1 : MIN_PROBED_DURATION_SEC;
  if (!clen || clen <= 1 || (!requireCompleteForDownload && (!dur || dur < minDur))) {
    return null;
  }

  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      timeout: 5500,
      signal,
      headers: {
        'User-Agent': userAgent,
        Range: `bytes=${clen - 1}-${clen - 1}`,
      },
    });
    if (res.status === 206) return true;
    if (res.status === 403) return false;
    return null;
  } catch {
    return null;
  }
}

async function callInnerTubePlayer(
  videoId: string,
  client: InnerTubeClientConfig,
  visitorData: string | null,
  signal?: AbortSignal
): Promise<any> {
  const clientObj: Record<string, any> = {
    clientName: client.name,
    clientVersion: client.version,
    hl: 'en',
    gl: 'US',
    utcOffsetMinutes: 0,
    ...client.fields,
  };
  if (visitorData) {
    clientObj.visitorData = visitorData;
  }

  const body: Record<string, any> = {
    videoId,
    context: { client: clientObj },
    contentCheckOk: true,
    racyCheckOk: true,
  };
  if (client.sendsPlaybackNonce) {
    body.contentPlaybackNonce = randomNonce(16);
    body.t = randomNonce(12);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': client.userAgent,
    'X-Goog-Api-Format-Version': '2',
    'X-YouTube-Client-Name': client.id,
    'X-YouTube-Client-Version': client.version,
    Origin: 'https://www.youtube.com',
    Accept: 'application/json',
  };
  if (visitorData) {
    headers['X-Goog-Visitor-Id'] = visitorData;
  }

  const res = await fetchWithTimeout(
    `https://youtubei.googleapis.com/youtubei/v1/player?key=${INNERTUBE_PUBLIC_KEY}&prettyPrint=false`,
    {
      method: 'POST',
      timeout: 9000,
      signal,
      headers,
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    throw new Error(`InnerTube ${client.name} HTTP ${res.status}`);
  }
  return res.json();
}

function selectAudioFormat(
  streamingData: any,
  quality: AudioQuality,
  requireM4aContainer: boolean
): { url: string; mimeType?: string; bitrate?: number; durationSec?: number } | null {
  const adaptive: any[] = Array.isArray(streamingData?.adaptiveFormats)
    ? streamingData.adaptiveFormats
    : [];

  let audioOnly = adaptive.filter(f => {
    const mime = String(f?.mimeType || '');
    return mime.startsWith('audio/') && typeof f?.url === 'string' && f.url.length > 0;
  });

  // Prefer original/default audio track when dubbed tracks exist
  const defaultTracks = audioOnly.filter(f => f?.audioTrack?.audioIsDefault === true);
  if (defaultTracks.length > 0) {
    audioOnly = defaultTracks;
  } else {
    const untagged = audioOnly.filter(f => !f?.audioTrack);
    if (untagged.length > 0) {
      audioOnly = untagged;
    }
  }

  if (requireM4aContainer) {
    const m4aOnly = audioOnly.filter(f => String(f?.mimeType || '').startsWith('audio/mp4'));
    if (m4aOnly.length > 0) {
      audioOnly = m4aOnly;
    }
  }

  let chosen: any = null;
  if (audioOnly.length > 0) {
    if (quality === 'normal') {
      chosen = [...audioOnly].sort(
        (a, b) => Math.abs((a.bitrate || 128000) - 128000) - Math.abs((b.bitrate || 128000) - 128000)
      )[0];
    } else if (quality === 'ultra') {
      chosen = [...audioOnly].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
    } else {
      // 'high': prefer audio/mp4 (AAC) with highest bitrate, then fallback to highest bitrate overall
      chosen = [...audioOnly].sort((a, b) => {
        const aM4a = String(a?.mimeType || '').startsWith('audio/mp4');
        const bM4a = String(b?.mimeType || '').startsWith('audio/mp4');
        if (aM4a && !bM4a) return -1;
        if (!aM4a && bM4a) return 1;
        return (b.bitrate || 0) - (a.bitrate || 0);
      })[0];
    }
  }

  // Fallback to muxed formats (e.g. itag 18) only if no audio-only format exists
  if (!chosen) {
    const muxed: any[] = Array.isArray(streamingData?.formats)
      ? streamingData.formats.filter(
          (f: any) =>
            String(f?.mimeType || '').startsWith('video/') &&
            typeof f?.url === 'string' &&
            f.url.length > 0
        )
      : [];
    if (muxed.length > 0) {
      chosen = [...muxed].sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0))[0];
    }
  }

  if (!chosen?.url) return null;

  const approxMs = Number(chosen.approxDurationMs);
  return {
    url: chosen.url,
    mimeType: chosen.mimeType,
    bitrate: chosen.bitrate,
    durationSec: !isNaN(approxMs) && approxMs > 0 ? approxMs / 1000 : undefined,
  };
}

/**
 * Resolves a YouTube videoId from a search query using InnerTube WEB search
 * (used for itunes_ album tracks when playing directly on device).
 */
async function searchVideoIdByQuery(query: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      `https://www.youtube.com/youtubei/v1/search?key=${INNERTUBE_PUBLIC_KEY}&prettyPrint=false`,
      {
        method: 'POST',
        timeout: 7000,
        signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': WEB_USER_AGENT,
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: WEB_CLIENT_VERSION,
              hl: 'en',
              gl: 'US',
            },
          },
          query: `${query} audio`,
        }),
      }
    );
    if (res.ok) {
      const text = await res.text();
      const m = text.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
      if (m && m[1]) return m[1];
    }
  } catch {
    // Fallback to backend search
  }

  try {
    const res = await fetchWithTimeout(
      `${API_URL}/api/search?q=${encodeURIComponent(query)}`,
      { timeout: 8000, signal }
    );
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list) && list[0]?.id) {
        return list[0].id;
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

async function resolveViaInnerTube(
  videoId: string,
  quality: AudioQuality,
  requireM4a: boolean,
  forceRefresh: boolean = false,
  signal?: AbortSignal
): Promise<ResolvedAudioStream | null> {
  let token = forceRefresh
    ? await replaceVisitorData(cachedVisitorData, signal)
    : await getVisitorData(signal);

  // 1. Primary path: VISIONOS with StreamProbe vetting
  for (let round = 0; round < 2; round++) {
    try {
      const root = await callInnerTubePlayer(videoId, VISIONOS_CLIENT, token, signal);
      const status = root?.playabilityStatus?.status || '';
      if (status === 'LOGIN_REQUIRED' || (status === 'OK' && !root?.streamingData)) {
        token = await replaceVisitorData(token, signal);
        continue;
      }
      if (status && status !== 'OK') {
        throw new Error(root?.playabilityStatus?.reason || `Video unavailable (${status})`);
      }

      const pick = selectAudioFormat(root?.streamingData, quality, requireM4a);
      if (pick) {
        if ((requireM4a || (token && vettedVisitorData !== token))) {
          const ok = await probeLastByte(pick.url, VISIONOS_CLIENT.userAgent, signal, requireM4a);
          if (ok === true && token) {
            await markTokenVetted(token);
          } else if (ok === false && round === 0) {
            token = await replaceVisitorData(token, signal);
            continue;
          }
        }
        return {
          videoId,
          audioUrl: pick.url,
          headers: { 'User-Agent': VISIONOS_CLIENT.userAgent },
          mimeType: pick.mimeType,
          bitrate: pick.bitrate,
          expiresAtMs: parseUrlExpiryMs(pick.url),
          source: 'innertube_visionos',
          durationSec:
            pick.durationSec ||
            (root?.videoDetails?.lengthSeconds ? Number(root.videoDetails.lengthSeconds) : undefined),
        };
      }
    } catch (e: any) {
      if (e?.name === 'AbortError' || signal?.aborted) throw e;
      // Continue to fallback clients
      break;
    }
  }

  // 2. Fallback native clients: ANDROID_VR then IOS
  for (const client of [ANDROID_VR_CLIENT, IOS_CLIENT]) {
    try {
      const root = await callInnerTubePlayer(videoId, client, token, signal);
      const status = root?.playabilityStatus?.status || '';
      if (status !== 'OK' || !root?.streamingData) continue;

      const pick = selectAudioFormat(root.streamingData, quality, requireM4a);
      if (pick) {
        if (requireM4a) {
          const ok = await probeLastByte(pick.url, client.userAgent, signal, true);
          if (ok === false) continue;
        }
        return {
          videoId,
          audioUrl: pick.url,
          headers: { 'User-Agent': client.userAgent },
          mimeType: pick.mimeType,
          bitrate: pick.bitrate,
          expiresAtMs: parseUrlExpiryMs(pick.url),
          source: client.sourceKey,
          durationSec:
            pick.durationSec ||
            (root?.videoDetails?.lengthSeconds ? Number(root.videoDetails.lengthSeconds) : undefined),
        };
      }
    } catch (e: any) {
      if (e?.name === 'AbortError' || signal?.aborted) throw e;
    }
  }

  return null;
}

async function resolveViaBackend(
  track: { id: string; title: string; artist?: string },
  quality: AudioQuality,
  endpoint: 'stream' | 'resolve-download',
  signal?: AbortSignal
): Promise<ResolvedAudioStream> {
  const queryParam = track.id.startsWith('itunes_')
    ? `query=${encodeURIComponent(`${track.title} ${track.artist || ''}`.trim())}`
    : `id=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;

  const res = await fetchWithTimeout(`${API_URL}/api/${endpoint}?${queryParam}&quality=${quality}`, {
    timeout: 22000,
    signal,
  });

  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Failed to resolve audio stream'));
  }

  const data = await res.json();
  if (!data?.audioUrl || typeof data.audioUrl !== 'string') {
    throw new Error('No playable audio stream URL was returned by the server.');
  }

  return {
    videoId: data.id || track.id,
    audioUrl: data.audioUrl,
    headers: data.headers && typeof data.headers === 'object' ? data.headers : undefined,
    mimeType: data.mimeType,
    bitrate: data.bitrate,
    expiresAtMs: data.expiresAtMs || parseUrlExpiryMs(data.audioUrl),
    source: 'backend',
  };
}

export function invalidateStreamCache(videoId?: string) {
  if (!videoId) {
    streamCache.clear();
    return;
  }
  for (const key of Array.from(streamCache.keys())) {
    if (key.startsWith(`${videoId}_`)) {
      streamCache.delete(key);
    }
  }
}

export async function resolveAudioStream(
  track: { id: string; title: string; artist?: string },
  options: {
    quality?: AudioQuality;
    forDownload?: boolean;
    forceRefresh?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<ResolvedAudioStream> {
  const quality = options.quality || 'high';
  const forDownload = Boolean(options.forDownload);
  const signal = options.signal;

  let videoId = track.id;
  if (!videoId || videoId.startsWith('itunes_')) {
    const query = `${track.title} ${track.artist || ''}`.trim();
    if (Platform.OS !== 'web' && query) {
      const foundId = await searchVideoIdByQuery(query, signal);
      if (foundId) videoId = foundId;
    }
  }

  const cacheKey = `${videoId}_${quality}_${forDownload ? 'dl' : 'play'}`;
  if (!options.forceRefresh) {
    const cached = streamCache.get(cacheKey);
    if (cached && cached.expiresAtMs - CACHE_EXPIRY_SAFETY_MS > Date.now()) {
      return cached;
    }
    streamCache.delete(cacheKey);

    const existing = inFlightAudio.get(cacheKey);
    if (existing) return existing;
  }

  const task = (async (): Promise<ResolvedAudioStream> => {
    // Native platforms: resolve directly on device so googlevideo IP matches device IP
    if (Platform.OS !== 'web' && videoId && !videoId.startsWith('itunes_')) {
      const direct = await resolveViaInnerTube(
        videoId,
        quality,
        forDownload,
        Boolean(options.forceRefresh),
        signal
      );
      if (direct) {
        if (streamCache.size >= MAX_STREAM_CACHE) {
          const oldestKey = streamCache.keys().next().value;
          if (oldestKey) streamCache.delete(oldestKey);
        }
        streamCache.set(cacheKey, direct);
        return direct;
      }
    }

    // Fallback to backend (or primary on web due to CORS)
    const backendRes = await resolveViaBackend(
      { ...track, id: videoId },
      quality,
      forDownload ? 'resolve-download' : 'stream',
      signal
    );
    if (streamCache.size >= MAX_STREAM_CACHE) {
      const oldestKey = streamCache.keys().next().value;
      if (oldestKey) streamCache.delete(oldestKey);
    }
    streamCache.set(cacheKey, backendRes);
    return backendRes;
  })();

  inFlightAudio.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightAudio.delete(cacheKey);
  }
}

export function prefetchAudioStream(
  track: { id: string; title: string; artist?: string } | null | undefined,
  quality: AudioQuality = 'high'
) {
  if (!track?.id || Platform.OS === 'web') return;
  resolveAudioStream(track, { quality }).catch(() => {
    // Best-effort background warm-up
  });
}

function pickProgressiveMp4(streamingData: any, maxHeight: number): any | null {
  const formats: any[] = Array.isArray(streamingData?.formats) ? streamingData.formats : [];
  const candidates = formats.filter(f => {
    const mime = String(f?.mimeType || '');
    return (
      mime.includes('video/mp4') &&
      typeof f?.url === 'string' &&
      f.url.length > 0 &&
      f?.vcodec !== 'none' &&
      f?.acodec !== 'none'
    );
  });
  if (candidates.length === 0) return null;

  const withinCap = candidates
    .filter(f => (f.height || 360) <= maxHeight)
    .sort((a, b) => (b.height || 0) - (a.height || 0));
  if (withinCap.length > 0) return withinCap[0];

  return [...candidates].sort((a, b) => (a.height || 0) - (b.height || 0))[0];
}

export async function resolveDownloadableVideoStream(
  track: { id: string; title: string; artist?: string },
  format: 'mp4_720' | 'mp4_1080' = 'mp4_720',
  options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
): Promise<ResolvedVideoStream> {
  const { forceRefresh = false, signal } = options;
  const maxHeight = format === 'mp4_1080' ? 1080 : 720;

  let videoId = track.id;
  if (!videoId || videoId.startsWith('itunes_')) {
    const query = `${track.title} ${track.artist || ''}`.trim();
    if (Platform.OS !== 'web' && query) {
      const foundId = await searchVideoIdByQuery(query, signal);
      if (foundId) videoId = foundId;
    }
  }

  if (Platform.OS !== 'web' && videoId && !videoId.startsWith('itunes_')) {
    let token = forceRefresh
      ? await replaceVisitorData(cachedVisitorData, signal)
      : await getVisitorData(signal);

    for (const client of [ANDROID_CLIENT, VISIONOS_CLIENT, ANDROID_VR_CLIENT, IOS_CLIENT]) {
      try {
        const root = await callInnerTubePlayer(videoId, client, token, signal);
        const status = root?.playabilityStatus?.status || '';
        if (status === 'LOGIN_REQUIRED' || (status === 'OK' && !root?.streamingData)) {
          token = await replaceVisitorData(token, signal);
          continue;
        }
        const bestMuxed = pickProgressiveMp4(root?.streamingData, maxHeight);
        if (bestMuxed?.url) {
          const ok = await probeLastByte(bestMuxed.url, client.userAgent, signal, true);
          if (ok === false) {
            token = await replaceVisitorData(token, signal);
            continue;
          }
          return {
            videoId,
            videoUrl: bestMuxed.url,
            headers: { 'User-Agent': client.userAgent },
            expiresAtMs: parseUrlExpiryMs(bestMuxed.url),
            source: client.sourceKey,
          };
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || signal?.aborted) throw e;
      }
    }
  }

  // Fallback to backend only if native InnerTube paths do not yield a downloadable MP4
  const queryParam = track.id?.startsWith('itunes_')
    ? `query=${encodeURIComponent(`${track.title} ${track.artist || ''}`.trim())}`
    : `id=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;
  const res = await fetchWithTimeout(`${API_URL}/api/resolve-download?${queryParam}`, {
    timeout: 22000,
    signal,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Failed to resolve downloadable video stream'));
  }
  const data = await res.json();
  const chosenUrl =
    format === 'mp4_1080'
      ? data.video1080Url || data.video720Url || data.fallbackVideoUrl
      : data.video720Url || data.fallbackVideoUrl;
  if (!chosenUrl || typeof chosenUrl !== 'string') {
    throw new Error('No downloadable MP4 video stream available for this item.');
  }
  return {
    videoId: data.id || videoId,
    videoUrl: chosenUrl,
    headers: data.headers && typeof data.headers === 'object' ? data.headers : undefined,
    expiresAtMs: data.expiresAtMs || parseUrlExpiryMs(chosenUrl),
    source: 'backend',
  };
}

export async function resolveVideoStream(
  track: { id: string; title: string; artist?: string },
  signal?: AbortSignal
): Promise<ResolvedVideoStream> {
  let videoId = track.id;
  if (!videoId || videoId.startsWith('itunes_')) {
    const query = `${track.title} ${track.artist || ''}`.trim();
    if (Platform.OS !== 'web' && query) {
      const foundId = await searchVideoIdByQuery(query, signal);
      if (foundId) videoId = foundId;
    }
  }

  if (Platform.OS !== 'web' && videoId && !videoId.startsWith('itunes_')) {
    let token = await getVisitorData(signal);
    for (let round = 0; round < 2; round++) {
      try {
        const root = await callInnerTubePlayer(videoId, VISIONOS_CLIENT, token, signal);
        const status = root?.playabilityStatus?.status || '';
        if (status === 'LOGIN_REQUIRED' || (status === 'OK' && !root?.streamingData)) {
          token = await replaceVisitorData(token, signal);
          continue;
        }
        const hlsUrl = root?.streamingData?.hlsManifestUrl;
        const bestMuxed = pickProgressiveMp4(root?.streamingData, 1080);
        const chosenUrl = hlsUrl || bestMuxed?.url;
        if (chosenUrl) {
          return {
            videoId,
            videoUrl: chosenUrl,
            headers: hlsUrl ? undefined : { 'User-Agent': VISIONOS_CLIENT.userAgent },
            expiresAtMs: parseUrlExpiryMs(chosenUrl),
            source: 'innertube_visionos',
          };
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || signal?.aborted) throw e;
        break;
      }
    }

    for (const client of [ANDROID_VR_CLIENT, IOS_CLIENT]) {
      try {
        const root = await callInnerTubePlayer(videoId, client, token, signal);
        const status = root?.playabilityStatus?.status || '';
        if (status !== 'OK' || !root?.streamingData) continue;
        const hlsUrl = root?.streamingData?.hlsManifestUrl;
        const bestMuxed = pickProgressiveMp4(root?.streamingData, 1080);
        const chosenUrl = hlsUrl || bestMuxed?.url;
        if (chosenUrl) {
          return {
            videoId,
            videoUrl: chosenUrl,
            headers: hlsUrl ? undefined : { 'User-Agent': client.userAgent },
            expiresAtMs: parseUrlExpiryMs(chosenUrl),
            source: client.sourceKey,
          };
        }
      } catch (e: any) {
        if (e?.name === 'AbortError' || signal?.aborted) throw e;
      }
    }
  }

  // Fallback to backend
  const queryParam = track.id?.startsWith('itunes_')
    ? `query=${encodeURIComponent(`${track.title} ${track.artist || ''}`.trim())}`
    : `id=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist || '')}`;
  const res = await fetchWithTimeout(`${API_URL}/api/stream?${queryParam}`, {
    timeout: 22000,
    signal,
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Failed to resolve video stream'));
  }
  const data = await res.json();
  const videoUrl = data.videoUrl || data.audioUrl;
  if (!videoUrl) {
    throw new Error('No valid stream format found');
  }
  return {
    videoId: data.id || videoId,
    videoUrl,
    audioUrl: data.audioUrl,
    headers: data.headers,
    expiresAtMs: data.expiresAtMs || parseUrlExpiryMs(videoUrl),
    source: 'backend',
  };
}
