export interface CountryOption {
  code: string;
  name: string;
  flag: string;
  regionHint?: string;
}

export interface LanguageOption {
  id: string;
  label: string;
  nativeLabel?: string;
}

export interface GenreOption {
  id: string;
  label: string;
  icon: string;
}

export const COUNTRIES: CountryOption[] = [
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰', regionHint: 'Urdu, Punjabi & Coke Studio' },
  { code: 'IN', name: 'India', flag: '🇮🇳', regionHint: 'Hindi, Punjabi & Indie' },
  { code: 'US', name: 'United States', flag: '🇺🇸', regionHint: 'Pop, Hip-Hop & R&B' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', regionHint: 'UK Pop, Indie & Grime' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪', regionHint: 'Arabic & Global Hits' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦', regionHint: 'Khaleeji & Arabic Pop' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', regionHint: 'R&B, Hip-Hop & Pop' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', regionHint: 'Indie, Electronic & Pop' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', regionHint: 'Electronic, Hip-Hop & Pop' },
  { code: 'FR', name: 'France', flag: '🇫🇷', regionHint: 'French Pop & Electronic' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸', regionHint: 'Latin, Flamenco & Pop' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹', regionHint: 'Italian Pop & Indie' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', regionHint: 'J-Pop, City Pop & Anime' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷', regionHint: 'K-Pop, K-R&B & Indie' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', regionHint: 'Sertanejo, Funk & MPB' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽', regionHint: 'Regional Mexican & Latin' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷', regionHint: 'Turkish Pop & Anatolian' },
  { code: 'ID', name: 'Indonesia', flag: '🇮🇩', regionHint: 'Indo Pop & Dangdut' },
  { code: 'MY', name: 'Malaysia', flag: '🇲🇾', regionHint: 'Malay Pop & Global' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭', regionHint: 'OPM & Pop Ballads' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', regionHint: 'Afrobeats & Alté' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', regionHint: 'Amapiano & Afro-House' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬', regionHint: 'Arabic Pop & Shaabi' },
  { code: 'BD', name: 'Bangladesh', flag: '🇧🇩', regionHint: 'Bangla Rock & Folk' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷', regionHint: 'Latin Trap & Rock Nacional' },
  { code: 'CO', name: 'Colombia', flag: '🇨🇴', regionHint: 'Reggaeton & Vallenato' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹', regionHint: 'Fado & Lusophone Pop' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱', regionHint: 'Dance, EDM & Dutch Pop' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪', regionHint: 'Scandi Pop & Electronic' },
  { code: 'NO', name: 'Norway', flag: '🇳🇴', regionHint: 'Nordic Pop & Electronic' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱', regionHint: 'Polish Hip-Hop & Pop' },
  { code: 'RU', name: 'Russia', flag: '🇷🇺', regionHint: 'Pop, Indie & Electronic' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬', regionHint: 'Mandopop, English & Malay' },
  { code: 'TH', name: 'Thailand', flag: '🇹🇭', regionHint: 'T-Pop & Indie' },
  { code: 'VN', name: 'Vietnam', flag: '🇻🇳', regionHint: 'V-Pop & Ballads' },
  { code: 'LK', name: 'Sri Lanka', flag: '🇱🇰', regionHint: 'Sinhala, Tamil & Pop' },
  { code: 'NP', name: 'Nepal', flag: '🇳🇵', regionHint: 'Nepali Folk & Indie' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', regionHint: 'Gengetone & Afropop' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', regionHint: 'Highlife & Afrobeats' },
  { code: 'MA', name: 'Morocco', flag: '🇲🇦', regionHint: 'Maghreb Pop & Gnawa' },
  { code: 'NZ', name: 'New Zealand', flag: '🇳🇿', regionHint: 'Indie & Electronic' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪', regionHint: 'Indie, Folk & Pop' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭', regionHint: 'European Pop & Electronic' },
  { code: 'AT', name: 'Austria', flag: '🇦🇹', regionHint: 'Classical, Pop & Electronic' },
  { code: 'BE', name: 'Belgium', flag: '🇧🇪', regionHint: 'Electronic, French & Dutch' },
  { code: 'GR', name: 'Greece', flag: '🇬🇷', regionHint: 'Greek Pop & Laïkó' },
  { code: 'CL', name: 'Chile', flag: '🇨🇱', regionHint: 'Latin Urban & Indie' },
  { code: 'PE', name: 'Peru', flag: '🇵🇪', regionHint: 'Latin Pop & Cumbia' },
  { code: 'QA', name: 'Qatar', flag: '🇶🇦', regionHint: 'Arabic & International' },
  { code: 'KW', name: 'Kuwait', flag: '🇰🇼', regionHint: 'Khaleeji & Arabic Pop' },
];

export const MUSIC_LANGUAGES: LanguageOption[] = [
  { id: 'English', label: 'English', nativeLabel: 'Global Pop & Hip-Hop' },
  { id: 'Urdu', label: 'Urdu', nativeLabel: 'اُردُو' },
  { id: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { id: 'Punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { id: 'Spanish', label: 'Spanish', nativeLabel: 'Español' },
  { id: 'Arabic', label: 'Arabic', nativeLabel: 'العربية' },
  { id: 'Korean', label: 'Korean', nativeLabel: '한국어' },
  { id: 'Japanese', label: 'Japanese', nativeLabel: '日本語' },
  { id: 'French', label: 'French', nativeLabel: 'Français' },
  { id: 'Portuguese', label: 'Portuguese', nativeLabel: 'Português' },
];

export const MUSIC_GENRES: GenreOption[] = [
  { id: 'Pop', label: 'Pop', icon: 'sparkles' },
  { id: 'Hip-Hop', label: 'Hip-Hop', icon: 'mic' },
  { id: 'Rock', label: 'Rock', icon: 'flash' },
  { id: 'Classical', label: 'Classical', icon: 'musical-note' },
  { id: 'Electronic', label: 'Electronic', icon: 'pulse' },
  { id: 'R&B', label: 'R&B', icon: 'heart' },
  { id: 'Jazz', label: 'Jazz', icon: 'cafe' },
  { id: 'Indie', label: 'Indie', icon: 'compass' },
  { id: 'Folk', label: 'Folk', icon: 'leaf' },
  { id: 'Traditional / Regional', label: 'Traditional / Regional', icon: 'globe' },
];

