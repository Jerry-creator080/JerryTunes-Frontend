import { Platform } from 'react-native';
import { API_URL, fetchWithTimeout, parseApiError } from '../config/api';

const INNERTUBE_PUBLIC_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const WEB_CLIENT_VERSION = '2.20260903.01.00';
const WEB_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;

export interface SearchTrackItem {
  id: string;
  title: string;
  artist: string;
  channelId?: string;
  channelAvatar?: string;
  artworkUrl: string;
  duration: string;
  views?: string;
  uploadedAt?: string;
  album?: string;
}

export interface SearchAlbumItem {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  releaseYear: string;
  trackCount: number;
  type: 'Album' | 'EP' | 'Single';
}

export interface SearchArtistItem {
  id: string;
  name: string;
  genre?: string;
  artworkUrl: string;
}

export interface SearchPlaylistItem {
  id: string;
  title: string;
  artist: string;
  channelId?: string;
  artworkUrl: string;
  videoCount?: number;
}

interface CacheEntry<T> {
  timestamp: number;
  data: T;
}

const musicCache = new Map<string, CacheEntry<SearchTrackItem[]>>();
const videoCache = new Map<string, CacheEntry<SearchTrackItem[]>>();
const albumCache = new Map<string, CacheEntry<SearchAlbumItem[]>>();
const artistCache = new Map<string, CacheEntry<SearchArtistItem[]>>();
const playlistCache = new Map<string, CacheEntry<SearchPlaylistItem[]>>();
const suggestionCache = new Map<string, CacheEntry<string[]>>();

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    map.delete(key);
    return null;
  }
  return entry.data;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, data: T) {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, { timestamp: Date.now(), data });
}

function normalizeUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractVideoRenderersFromSection(node: any, out: any[]) {
  if (!node || typeof node !== 'object') return;
  if (node.videoRenderer?.videoId) {
    out.push(node.videoRenderer);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) extractVideoRenderersFromSection(item, out);
    return;
  }
  for (const key of Object.keys(node)) {
    if (
      key === 'contents' ||
      key === 'items' ||
      key === 'itemSectionRenderer' ||
      key === 'richItemRenderer' ||
      key === 'content' ||
      key === 'sectionListRenderer' ||
      key === 'primaryContents' ||
      key === 'twoColumnSearchResultsRenderer'
    ) {
      extractVideoRenderersFromSection(node[key], out);
    }
  }
}

function parseInnerTubeVideos(root: any): SearchTrackItem[] {
  const rawRenderers: any[] = [];
  extractVideoRenderersFromSection(root?.contents, rawRenderers);

  const seenIds = new Set<string>();
  const items: SearchTrackItem[] = [];

  for (const v of rawRenderers) {
    const id = typeof v?.videoId === 'string' ? v.videoId.trim() : '';
    if (!id || seenIds.has(id)) continue;

    // Skip promoted ads if marked
    if (v?.badges?.some((b: any) => b?.metadataBadgeRenderer?.label === 'Ad')) {
      continue;
    }

    const title =
      v?.title?.runs?.map((r: any) => r.text).join('') ||
      v?.title?.simpleText ||
      '';
    if (!title.trim()) continue;

    const artist =
      v?.ownerText?.runs?.map((r: any) => r.text).join('') ||
      v?.longBylineText?.runs?.map((r: any) => r.text).join('') ||
      v?.shortBylineText?.runs?.map((r: any) => r.text).join('') ||
      'YouTube';

    const channelId =
      v?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
      v?.longBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;

    const thumbs: any[] = Array.isArray(v?.thumbnail?.thumbnails) ? v.thumbnail.thumbnails : [];
    const bestThumb = normalizeUrl(thumbs[thumbs.length - 1]?.url) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

    const channelThumbs: any[] =
      v?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails || [];
    const channelAvatar = normalizeUrl(channelThumbs[channelThumbs.length - 1]?.url);

    let duration = v?.lengthText?.simpleText || '';
    if (!duration && Array.isArray(v?.thumbnailOverlays)) {
      const timeOverlay = v.thumbnailOverlays.find(
        (o: any) => o?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText
      );
      duration = timeOverlay?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText || '';
    }
    if (duration === 'SHORTS' || duration === 'LIVE') {
      // Keep LIVE/SHORTS label cleanly or skip shorts in music
    }

    const views =
      v?.shortViewCountText?.simpleText ||
      v?.viewCountText?.simpleText ||
      '';
    const uploadedAt = v?.publishedTimeText?.simpleText || '';

    seenIds.add(id);
    items.push({
      id,
      title: title.trim(),
      artist: artist.trim(),
      channelId,
      channelAvatar: channelAvatar || undefined,
      artworkUrl: bestThumb,
      duration: duration.trim(),
      views: views.trim() || undefined,
      uploadedAt: uploadedAt.trim() || undefined,
    });
  }

  return items;
}

function parseDurationSeconds(dur?: string): number {
  if (!dur) return 0;
  const parts = dur.split(':').map((p) => Number(p.trim()));
  if (parts.some(isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function scoreResult(
  item: SearchTrackItem,
  query: string,
  originalIndex: number,
  mode: 'music' | 'video'
): number {
  const normQuery = normalizeText(query);
  const normTitle = normalizeText(item.title);
  const normArtist = normalizeText(item.artist);

  if (!normQuery) return -originalIndex;

  let score = 0;

  if (normTitle === normQuery) score += 70;
  else if (normTitle.startsWith(normQuery)) score += 45;
  else if (normTitle.includes(normQuery)) score += 30;

  if (normArtist === normQuery) score += 35;
  else if (normArtist.includes(normQuery)) score += 18;

  const tokens = normQuery.split(' ').filter((t) => t.length > 0);
  if (tokens.length > 0) {
    let matchedTitle = 0;
    let matchedCombined = 0;
    const combined = `${normTitle} ${normArtist}`;
    for (const token of tokens) {
      if (normTitle.includes(token)) matchedTitle++;
      if (combined.includes(token)) matchedCombined++;
    }
    score += (matchedTitle / tokens.length) * 32;
    score += (matchedCombined / tokens.length) * 18;
  }

  if (mode === 'music') {
    const tLower = item.title.toLowerCase();
    const wantsMix =
      normQuery.includes('mix') ||
      normQuery.includes('jukebox') ||
      normQuery.includes('playlist') ||
      normQuery.includes('mashup');
    if (tLower.includes('official audio') || tLower.includes('official video')) score += 8;
    const durSec = parseDurationSeconds(item.duration);
    if (!wantsMix) {
      if (durSec >= 60 && durSec <= 540) score += 14;
      else if (durSec > 720) score -= 28;
      if (
        tLower.includes('1 hour') ||
        tLower.includes('jukebox') ||
        tLower.includes('nonstop') ||
        tLower.includes('mashup') ||
        tLower.includes('top hits') ||
        tLower.includes('trending songs') ||
        tLower.includes('spotify playlist')
      ) {
        score -= 22;
      }
    }
  }

  // Slight tie-breaker preserving YouTube's primary relevance order
  score -= originalIndex * 0.45;
  return score;
}

function rankAndDedupe(
  items: SearchTrackItem[],
  query: string,
  mode: 'music' | 'video'
): SearchTrackItem[] {
  const seen = new Set<string>();
  const unique: SearchTrackItem[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push({
      ...item,
      artworkUrl: normalizeUrl(item.artworkUrl) || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
    });
  }

  return unique
    .map((item, idx) => ({ item, score: scoreResult(item, query, idx, mode) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

async function fetchInnerTubeSearch(
  query: string,
  options: { countryCode?: string; params?: string; signal?: AbortSignal } = {}
): Promise<any> {
  const gl = (options.countryCode || 'US').toUpperCase();
  const body: Record<string, any> = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: WEB_CLIENT_VERSION,
        hl: 'en',
        gl,
      },
    },
    query,
  };
  if (options.params) {
    body.params = options.params;
  }

  const res = await fetchWithTimeout(
    `https://www.youtube.com/youtubei/v1/search?key=${INNERTUBE_PUBLIC_KEY}&prettyPrint=false`,
    {
      method: 'POST',
      timeout: 9000,
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': WEB_USER_AGENT,
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    throw new Error(`YouTube search failed (HTTP ${res.status})`);
  }
  return res.json();
}

export async function searchMusicTracks(
  query: string,
  options: { countryCode?: string; signal?: AbortSignal; limit?: number } = {}
): Promise<SearchTrackItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const gl = (options.countryCode || 'US').toUpperCase();
  const cacheKey = `music:${gl}:${clean.toLowerCase()}`;
  const cached = getCached(musicCache, cacheKey);
  if (cached) return cached.slice(0, options.limit || 25);

  if (Platform.OS !== 'web') {
    try {
      const root = await fetchInnerTubeSearch(clean, {
        countryCode: gl,
        params: 'EgIQAQ%3D%3D',
        signal: options.signal,
      });
      const parsed = parseInnerTubeVideos(root);
      if (parsed.length > 0) {
        const ranked = rankAndDedupe(parsed, clean, 'music');
        setCached(musicCache, cacheKey, ranked);
        return ranked.slice(0, options.limit || 25);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
    }
  }

  // Fallback to backend API (or primary on web)
  const res = await fetchWithTimeout(
    `${API_URL}/api/search?q=${encodeURIComponent(clean)}`,
    { timeout: 10000, signal: options.signal }
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Unable to search tracks'));
  }
  const data = await res.json();
  const list: SearchTrackItem[] = Array.isArray(data) ? data : [];
  const ranked = rankAndDedupe(list, clean, 'music');
  setCached(musicCache, cacheKey, ranked);
  return ranked.slice(0, options.limit || 25);
}

export async function searchYouTubeVideos(
  query: string,
  options: { countryCode?: string; signal?: AbortSignal; limit?: number } = {}
): Promise<SearchTrackItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const gl = (options.countryCode || 'US').toUpperCase();
  const cacheKey = `video:${gl}:${clean.toLowerCase()}`;
  const cached = getCached(videoCache, cacheKey);
  if (cached) return cached.slice(0, options.limit || 24);

  if (Platform.OS !== 'web') {
    try {
      // params: EgIQAQ%3D%3D restricts YouTube InnerTube results strictly to videos
      const root = await fetchInnerTubeSearch(clean, {
        countryCode: gl,
        params: 'EgIQAQ%3D%3D',
        signal: options.signal,
      });
      const parsed = parseInnerTubeVideos(root);
      const ranked = rankAndDedupe(parsed, clean, 'video');
      setCached(videoCache, cacheKey, ranked);
      return ranked.slice(0, options.limit || 24);
    } catch (err: any) {
      if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
    }
  }

  const res = await fetchWithTimeout(
    `${API_URL}/api/search?q=${encodeURIComponent(clean)}`,
    { timeout: 10000, signal: options.signal }
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Unable to search YouTube videos'));
  }
  const data = await res.json();
  const list: SearchTrackItem[] = Array.isArray(data) ? data : [];
  const ranked = rankAndDedupe(list, clean, 'video');
  setCached(videoCache, cacheKey, ranked);
  return ranked.slice(0, options.limit || 24);
}

export async function fetchYouTubeSuggestions(
  query: string,
  signal?: AbortSignal
): Promise<string[]> {
  const clean = query.trim();
  if (!clean) return [];

  const cacheKey = `sug:${clean.toLowerCase()}`;
  const cached = getCached(suggestionCache, cacheKey);
  if (cached) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(clean)}`,
      { timeout: 4500, signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const rawList: string[] = Array.isArray(json?.[1]) ? json[1] : [];
    const seen = new Set<string>();
    const suggestions: string[] = [];
    for (const s of rawList) {
      if (typeof s !== 'string') continue;
      const trimmed = s.trim();
      const low = trimmed.toLowerCase();
      if (!trimmed || seen.has(low)) continue;
      seen.add(low);
      suggestions.push(trimmed);
      if (suggestions.length >= 8) break;
    }
    setCached(suggestionCache, cacheKey, suggestions);
    return suggestions;
  } catch {
    return [];
  }
}

export async function searchAlbums(
  query: string,
  options: { countryCode?: string; signal?: AbortSignal; limit?: number } = {}
): Promise<SearchAlbumItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const country = (options.countryCode || 'US').toLowerCase();
  const limit = options.limit || 16;
  const cacheKey = `album:${country}:${limit}:${clean.toLowerCase()}`;
  const cached = getCached(albumCache, cacheKey);
  if (cached) return cached;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&entity=album&country=${encodeURIComponent(country)}&limit=${limit}`;
  const res = await fetchWithTimeout(url, { timeout: 8000, signal: options.signal });
  if (!res.ok) return [];

  const data = await res.json();
  const seen = new Set<string>();
  const albums: SearchAlbumItem[] = [];

  for (const item of data?.results || []) {
    const id = String(item.collectionId || '');
    const title = item.collectionName?.trim();
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);

    const trackCount = item.trackCount || 1;
    const type: 'Album' | 'EP' | 'Single' =
      trackCount <= 2 || title.toLowerCase().includes('single')
        ? 'Single'
        : trackCount <= 5 || title.toLowerCase().includes('ep')
        ? 'EP'
        : 'Album';

    albums.push({
      id,
      title,
      artist: item.artistName || 'Unknown Artist',
      artworkUrl: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
      releaseYear: item.releaseDate
        ? String(new Date(item.releaseDate).getFullYear())
        : '2024',
      trackCount,
      type,
    });
  }

  setCached(albumCache, cacheKey, albums);
  return albums;
}

export async function searchArtists(
  query: string,
  options: { countryCode?: string; signal?: AbortSignal; limit?: number } = {}
): Promise<SearchArtistItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const country = (options.countryCode || 'US').toLowerCase();
  const limit = options.limit || 12;
  const cacheKey = `artist:${country}:${clean.toLowerCase()}`;
  const cached = getCached(artistCache, cacheKey);
  if (cached) return cached.slice(0, limit);

  const artistUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&entity=musicArtist&country=${encodeURIComponent(country)}&limit=${limit}`;
  const albumUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&entity=album&country=${encodeURIComponent(country)}&limit=18`;

  const [artistRes, albumRes] = await Promise.all([
    fetchWithTimeout(artistUrl, { timeout: 8000, signal: options.signal }).catch(() => null),
    fetchWithTimeout(albumUrl, { timeout: 8000, signal: options.signal }).catch(() => null),
  ]);

  const artworkByArtist = new Map<string, string>();
  if (albumRes && albumRes.ok) {
    try {
      const albJson = await albumRes.json();
      for (const a of albJson?.results || []) {
        const key = String(a.artistName || '').toLowerCase().trim();
        if (key && !artworkByArtist.has(key) && a.artworkUrl100) {
          artworkByArtist.set(key, a.artworkUrl100.replace('100x100bb', '600x600bb'));
        }
      }
    } catch {
      // Ignored
    }
  }

  const artists: SearchArtistItem[] = [];
  const seenNames = new Set<string>();

  if (artistRes && artistRes.ok) {
    try {
      const artJson = await artistRes.json();
      for (const item of artJson?.results || []) {
        const name = item.artistName?.trim();
        if (!name) continue;
        const lower = name.toLowerCase();
        if (seenNames.has(lower)) continue;
        seenNames.add(lower);
        artists.push({
          id: String(item.artistId || lower),
          name,
          genre: item.primaryGenreName || 'Artist',
          artworkUrl: artworkByArtist.get(lower) || '',
        });
      }
    } catch {
      // Ignored
    }
  }

  setCached(artistCache, cacheKey, artists);
  return artists.slice(0, limit);
}

export async function searchPlaylists(
  query: string,
  options: { countryCode?: string; signal?: AbortSignal } = {}
): Promise<SearchPlaylistItem[]> {
  const clean = query.trim();
  if (!clean) return [];

  const gl = (options.countryCode || 'US').toUpperCase();
  const cacheKey = `playlist:${gl}:${clean.toLowerCase()}`;
  const cached = getCached(playlistCache, cacheKey);
  if (cached) return cached;

  if (Platform.OS !== 'web') {
    try {
      const root = await fetchInnerTubeSearch(clean, {
        countryCode: gl,
        params: 'EgIQAw%3D%3D',
        signal: options.signal,
      });
      const sections =
        root?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
      const found: SearchPlaylistItem[] = [];
      const seen = new Set<string>();

      for (const sec of sections) {
        for (const c of sec?.itemSectionRenderer?.contents || []) {
          const pl = c?.playlistRenderer;
          const lockup = c?.lockupViewModel;
          if (pl?.playlistId && !seen.has(pl.playlistId)) {
            seen.add(pl.playlistId);
            const thumbs = pl.thumbnails?.[0]?.thumbnails || [];
            found.push({
              id: pl.playlistId,
              title: pl.title?.simpleText || 'Playlist',
              artist:
                pl.longBylineText?.runs?.map((r: any) => r.text).join('') ||
                pl.shortBylineText?.runs?.map((r: any) => r.text).join('') ||
                'YouTube Music',
              artworkUrl: normalizeUrl(thumbs[thumbs.length - 1]?.url),
              videoCount: pl.videoCount ? Number(pl.videoCount) : undefined,
            });
          } else if (lockup?.contentId && lockup?.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' && !seen.has(lockup.contentId)) {
            seen.add(lockup.contentId);
            const title = lockup?.metadata?.lockupMetadataViewModel?.title?.content || 'Playlist';
            const thumbs =
              lockup?.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ||
              [];
            found.push({
              id: lockup.contentId,
              title,
              artist: 'YouTube Music',
              artworkUrl: normalizeUrl(thumbs[thumbs.length - 1]?.url),
            });
          }
        }
      }

      if (found.length > 0) {
        setCached(playlistCache, cacheKey, found);
        return found;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || options.signal?.aborted) throw err;
    }
  }

  try {
    const res = await fetchWithTimeout(
      `${API_URL}/api/search/playlists?q=${encodeURIComponent(clean)}`,
      { timeout: 8000, signal: options.signal }
    );
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setCached(playlistCache, cacheKey, list);
      return list;
    }
  } catch {
    // Ignore
  }

  return [];
}

