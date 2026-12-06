import { API_URL, fetchWithTimeout } from '../config/api';
import type { CountryOption } from '../data/personalizationData';
import {
  searchMusicTracks,
  searchYouTubeVideos,
  SearchTrackItem,
  SearchAlbumItem,
  SearchArtistItem,
} from './searchService';

export interface HomeChartItem {
  id: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  tracks: SearchTrackItem[];
}

export interface PersonalizedHomeFeed {
  quickPicks: SearchTrackItem[];
  regionalPicks: SearchTrackItem[];
  topAlbums: SearchAlbumItem[];
  topArtists: SearchArtistItem[];
  charts: HomeChartItem[];
  videos: SearchTrackItem[];
  personalizedTitle: string;
  regionalTitle: string;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function parseItunesTopSongs(feedJson: any): SearchTrackItem[] {
  const entries = feedJson?.feed?.entry;
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry: any): SearchTrackItem | null => {
      const id = entry?.id?.attributes?.['im:id'] ? `itunes_${entry.id.attributes['im:id']}` : '';
      const title = entry?.['im:name']?.label?.trim();
      const artist = entry?.['im:artist']?.label?.trim();
      const images = Array.isArray(entry?.['im:image']) ? entry['im:image'] : [];
      const rawArt = images[images.length - 1]?.label || '';
      const artworkUrl = rawArt.replace(/\d+x\d+bb/, '600x600bb');
      if (!id || !title || !artist) return null;
      return {
        id,
        title,
        artist,
        artworkUrl,
        duration: '',
        album: entry?.['im:collection']?.['im:name']?.label || '',
      };
    })
    .filter(Boolean) as SearchTrackItem[];
}

function parseItunesTopAlbums(feedJson: any): SearchAlbumItem[] {
  const entries = feedJson?.feed?.entry;
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry: any): SearchAlbumItem | null => {
      const id = String(entry?.id?.attributes?.['im:id'] || '');
      const title = entry?.['im:name']?.label?.trim();
      const artist = entry?.['im:artist']?.label?.trim();
      const images = Array.isArray(entry?.['im:image']) ? entry['im:image'] : [];
      const rawArt = images[images.length - 1]?.label || '';
      const artworkUrl = rawArt.replace(/\d+x\d+bb/, '600x600bb');
      const releaseDate = entry?.['im:releaseDate']?.label;
      const itemCount = Number(entry?.['im:itemCount']?.label || 1);
      if (!id || !title || !artist) return null;
      return {
        id,
        title,
        artist,
        artworkUrl,
        releaseYear: releaseDate ? String(new Date(releaseDate).getFullYear()) : '2025',
        trackCount: isNaN(itemCount) ? 1 : itemCount,
        type: itemCount <= 2 ? 'Single' : itemCount <= 5 ? 'EP' : 'Album',
      };
    })
    .filter(Boolean) as SearchAlbumItem[];
}

async function fetchItunesRss(
  countryCode: string,
  kind: 'topsongs' | 'topalbums',
  limit: number,
  signal?: AbortSignal
): Promise<any | null> {
  try {
    const cc = countryCode.toLowerCase();
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/${encodeURIComponent(cc)}/rss/${kind}/limit=${limit}/json`,
      { timeout: 7000, signal }
    );
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback handled by caller
  }
  return null;
}

export async function fetchPersonalizedHomeFeed(options: {
  country: CountryOption | null;
  musicLanguages: string[];
  musicGenres: string[];
  signal?: AbortSignal;
}): Promise<PersonalizedHomeFeed> {
  const { country, musicLanguages, musicGenres, signal } = options;
  const countryCode = country?.code || 'US';

  // Build real discovery queries from user's selected preferences (never fabricate results)
  const primaryLang = musicLanguages[0] || '';
  const secondaryLang = musicLanguages[1] || '';
  const primaryGenre = musicGenres[0] || '';
  const secondaryGenre = musicGenres[1] || '';

  const tasteTerms: string[] = [];
  if (primaryLang && primaryGenre) {
    tasteTerms.push(`${primaryLang} ${primaryGenre} songs`);
  } else if (primaryLang) {
    tasteTerms.push(`best ${primaryLang} music songs`);
  } else if (primaryGenre) {
    tasteTerms.push(`best ${primaryGenre} songs`);
  }

  if (secondaryLang && secondaryLang !== primaryLang) {
    tasteTerms.push(`${secondaryLang} ${secondaryGenre || primaryGenre || 'hit'} songs`);
  } else if (secondaryGenre && secondaryGenre !== primaryGenre) {
    tasteTerms.push(`${primaryLang || ''} ${secondaryGenre} music`.trim());
  }

  const regionalQuery = country
    ? `top songs ${country.name}`
    : 'popular music hits';

  const [
    itunesSongsJson,
    itunesAlbumsJson,
    tasteTracksPrimary,
    tasteTracksSecondary,
    regionalYtTracks,
    backendHomeData,
    ytVideos,
  ] = await Promise.all([
    fetchItunesRss(countryCode, 'topsongs', 15, signal),
    fetchItunesRss(countryCode, 'topalbums', 12, signal),
    tasteTerms[0]
      ? searchMusicTracks(tasteTerms[0], { countryCode, signal, limit: 10 }).catch(() => [])
      : Promise.resolve([]),
    tasteTerms[1]
      ? searchMusicTracks(tasteTerms[1], { countryCode, signal, limit: 8 }).catch(() => [])
      : Promise.resolve([]),
    searchMusicTracks(regionalQuery, { countryCode, signal, limit: 10 }).catch(() => []),
    fetchWithTimeout(`${API_URL}/api/home`, { timeout: 9000, signal })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    searchYouTubeVideos(
      primaryLang
        ? `${primaryLang} official music video`
        : country
        ? `${country.name} music video`
        : 'official music video',
      { countryCode, signal, limit: 12 }
    ).catch(() => []),
  ]);

  const regionalChartSongs = parseItunesTopSongs(itunesSongsJson);
  const regionalTopAlbums = parseItunesTopAlbums(itunesAlbumsJson);

  const backendQuickPicks: SearchTrackItem[] = Array.isArray(backendHomeData?.quickPicks)
    ? backendHomeData.quickPicks
    : Array.isArray(backendHomeData?.trending)
    ? backendHomeData.trending
    : [];

  // Interleave user's taste tracks + regional chart tracks + general discovery
  // ("Do not simply filter out every other song. Prioritize the user's preferences while allowing music discovery.")
  const combinedTaste = dedupeById([...tasteTracksPrimary, ...tasteTracksSecondary]);
  const combinedRegional = dedupeById([...regionalChartSongs, ...regionalYtTracks]);

  const quickPicksInterleaved: SearchTrackItem[] = [];
  const maxLen = Math.max(combinedTaste.length, combinedRegional.length, backendQuickPicks.length);
  for (let i = 0; i < maxLen && quickPicksInterleaved.length < 16; i++) {
    if (combinedTaste[i]) quickPicksInterleaved.push(combinedTaste[i]);
    if (combinedRegional[i]) quickPicksInterleaved.push(combinedRegional[i]);
    if (i % 2 === 1 && backendQuickPicks[i]) quickPicksInterleaved.push(backendQuickPicks[i]);
  }
  const quickPicks = dedupeById(quickPicksInterleaved).slice(0, 12);

  // Albums: prefer real regional RSS albums + backend curated albums
  const backendAlbums: SearchAlbumItem[] = Array.isArray(backendHomeData?.topAlbums)
    ? backendHomeData.topAlbums
    : [];
  const topAlbums = dedupeById([...regionalTopAlbums, ...backendAlbums]).slice(0, 12);

  // Artists: derive real local & taste-matched artists from real regional songs/albums + taste tracks
  const artistMap = new Map<string, SearchArtistItem>();
  const registerArtist = (name?: string, artworkUrl?: string, genre?: string) => {
    const clean = name?.trim();
    if (!clean) return;
    // Skip generic YouTube aggregator names when building artist suggestions
    const lower = clean.toLowerCase();
    if (
      lower === 'youtube' ||
      lower === 'various artists' ||
      lower.includes('music hunter') ||
      lower.includes('jukebox')
    ) {
      return;
    }
    if (!artistMap.has(lower)) {
      artistMap.set(lower, {
        id: `art-${lower.replace(/[^a-z0-9]/g, '-')}`,
        name: clean,
        genre,
        artworkUrl: artworkUrl || '',
      });
    } else if (!artistMap.get(lower)!.artworkUrl && artworkUrl) {
      artistMap.get(lower)!.artworkUrl = artworkUrl;
    }
  };

  for (const s of regionalChartSongs) registerArtist(s.artist, s.artworkUrl);
  for (const a of regionalTopAlbums) registerArtist(a.artist, a.artworkUrl);
  for (const t of combinedTaste) registerArtist(t.artist, t.channelAvatar || t.artworkUrl);
  if (Array.isArray(backendHomeData?.topArtists)) {
    for (const ba of backendHomeData.topArtists) {
      registerArtist(ba.name, ba.artworkUrl);
    }
  }
  const topArtists = Array.from(artistMap.values()).slice(0, 12);

  // Compact Charts (real data backed, capped cleanly)
  const charts: HomeChartItem[] = [];
  if (regionalChartSongs.length > 0) {
    charts.push({
      id: `chart-country-${countryCode.toLowerCase()}`,
      title: country ? `Top in ${country.name}` : 'Top Songs Chart',
      subtitle: `${regionalChartSongs.length} trending tracks`,
      artworkUrl: regionalChartSongs[0]?.artworkUrl || '',
      tracks: regionalChartSongs,
    });
  }
  if (combinedTaste.length > 0 && (primaryLang || primaryGenre)) {
    const tasteLabel = [primaryLang, primaryGenre].filter(Boolean).join(' • ');
    charts.push({
      id: 'chart-taste',
      title: `${tasteLabel} Picks`,
      subtitle: `${combinedTaste.length} curated tracks`,
      artworkUrl: combinedTaste[0]?.artworkUrl || '',
      tracks: combinedTaste,
    });
  }
  if (regionalYtTracks.length > 0) {
    charts.push({
      id: 'chart-viral',
      title: country ? `${country.name} Viral` : 'Global Viral Hits',
      subtitle: `${regionalYtTracks.length} popular tracks`,
      artworkUrl: regionalYtTracks[0]?.artworkUrl || '',
      tracks: regionalYtTracks,
    });
  }

  const backendVideos: SearchTrackItem[] = Array.isArray(backendHomeData?.videos)
    ? backendHomeData.videos
    : [];
  const videos = dedupeById([...ytVideos, ...backendVideos]).slice(0, 15);

  const personalizedTitle =
    primaryLang && primaryGenre
      ? `${primaryLang} & ${primaryGenre} Mix`
      : primaryLang
      ? `${primaryLang} Picks`
      : primaryGenre
      ? `${primaryGenre} Highlights`
      : 'Quick Picks';

  const regionalTitle = country ? `Popular in ${country.name}` : 'Discover Releases';

  return {
    quickPicks,
    regionalPicks: combinedRegional.slice(0, 12),
    topAlbums,
    topArtists,
    charts: charts.slice(0, 4),
    videos,
    personalizedTitle,
    regionalTitle,
  };
}

