import type { CountryOption } from '../data/personalizationData';

export interface PersonalizedGreeting {
  primary: string;
  subtitle: string;
}

type DayPeriod = 'morning' | 'afternoon' | 'evening';

const getDayPeriod = (hour: number): DayPeriod => {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  return 'evening';
};

const ENGLISH_GREETINGS: Record<DayPeriod, string> = {
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
};

/**
 * Reliable country-level greetings that combine cultural warmth with English
 * clarity, without assuming every listener in a country speaks a single language.
 */
const LOCALIZED_GREETINGS: Record<string, Record<DayPeriod, string>> = {
  PK: {
    morning: 'Assalam-o-Alaikum • Good morning',
    afternoon: 'Assalam-o-Alaikum • Good afternoon',
    evening: 'Assalam-o-Alaikum • Good evening',
  },
  IN: {
    morning: 'Namaste • Good morning',
    afternoon: 'Namaste • Good afternoon',
    evening: 'Namaste • Good evening',
  },
  SA: {
    morning: 'Sabah al-khair • Good morning',
    afternoon: 'Marhaba • Good afternoon',
    evening: "Masa' al-khair • Good evening",
  },
  AE: {
    morning: 'Sabah al-khair • Good morning',
    afternoon: 'Marhaba • Good afternoon',
    evening: "Masa' al-khair • Good evening",
  },
  EG: {
    morning: 'Sabah al-khair • Good morning',
    afternoon: 'Ahlan • Good afternoon',
    evening: "Masa' al-khair • Good evening",
  },
  QA: {
    morning: 'Sabah al-khair • Good morning',
    afternoon: 'Marhaba • Good afternoon',
    evening: "Masa' al-khair • Good evening",
  },
  KW: {
    morning: 'Sabah al-khair • Good morning',
    afternoon: 'Marhaba • Good afternoon',
    evening: "Masa' al-khair • Good evening",
  },
  MA: {
    morning: 'Salam • Good morning',
    afternoon: 'Salam • Good afternoon',
    evening: 'Salam • Good evening',
  },
  ES: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  MX: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  AR: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  CO: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  CL: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  PE: {
    morning: 'Buenos días',
    afternoon: 'Buenas tardes',
    evening: 'Buenas noches',
  },
  FR: {
    morning: 'Bonjour',
    afternoon: 'Bon après-midi',
    evening: 'Bonsoir',
  },
  DE: {
    morning: 'Guten Morgen',
    afternoon: 'Guten Tag',
    evening: 'Guten Abend',
  },
  AT: {
    morning: 'Guten Morgen',
    afternoon: 'Guten Tag',
    evening: 'Guten Abend',
  },
  IT: {
    morning: 'Buongiorno',
    afternoon: 'Buon pomeriggio',
    evening: 'Buonasera',
  },
  JP: {
    morning: 'Ohayō • Good morning',
    afternoon: 'Konnichiwa • Good afternoon',
    evening: 'Konbanwa • Good evening',
  },
  KR: {
    morning: 'Annyeonghaseyo • Good morning',
    afternoon: 'Annyeonghaseyo • Good afternoon',
    evening: 'Annyeonghaseyo • Good evening',
  },
  BR: {
    morning: 'Bom dia',
    afternoon: 'Boa tarde',
    evening: 'Boa noite',
  },
  PT: {
    morning: 'Bom dia',
    afternoon: 'Boa tarde',
    evening: 'Boa noite',
  },
  TR: {
    morning: 'Günaydın',
    afternoon: 'İyi günler',
    evening: 'İyi akşamlar',
  },
  ID: {
    morning: 'Selamat pagi',
    afternoon: 'Selamat siang',
    evening: 'Selamat malam',
  },
  MY: {
    morning: 'Selamat pagi',
    afternoon: 'Selamat petang',
    evening: 'Selamat malam',
  },
  BD: {
    morning: 'Shubho shokal • Good morning',
    afternoon: 'Shubho dupur • Good afternoon',
    evening: 'Shubho shondha • Good evening',
  },
  PH: {
    morning: 'Magandang umaga • Good morning',
    afternoon: 'Magandang hapon • Good afternoon',
    evening: 'Magandang gabi • Good evening',
  },
  NL: {
    morning: 'Goedemorgen',
    afternoon: 'Goedemiddag',
    evening: 'Goedenavond',
  },
  SE: {
    morning: 'God morgon',
    afternoon: 'God eftermiddag',
    evening: 'God kväll',
  },
  NO: {
    morning: 'God morgen',
    afternoon: 'God ettermiddag',
    evening: 'God kveld',
  },
  PL: {
    morning: 'Dzień dobry',
    afternoon: 'Dzień dobry',
    evening: 'Dobry wieczór',
  },
  TH: {
    morning: 'Sawasdee • Good morning',
    afternoon: 'Sawasdee • Good afternoon',
    evening: 'Sawasdee • Good evening',
  },
  VN: {
    morning: 'Chào buổi sáng',
    afternoon: 'Chào buổi chiều',
    evening: 'Chào buổi tối',
  },
  GR: {
    morning: 'Kalimera • Good morning',
    afternoon: 'Kalispera • Good afternoon',
    evening: 'Kalispera • Good evening',
  },
  NG: {
    morning: 'Good morning',
    afternoon: 'Good afternoon',
    evening: 'Good evening',
  },
  AU: {
    morning: "G'day • Good morning",
    afternoon: "G'day • Good afternoon",
    evening: 'Good evening',
  },
};

export function getPersonalizedGreeting(
  country: CountryOption | null,
  languages: string[] = [],
  now: Date = new Date()
): PersonalizedGreeting {
  const period = getDayPeriod(now.getHours());
  const english = ENGLISH_GREETINGS[period];

  if (!country) {
    return {
      primary: english,
      subtitle: 'Discover music tailored to you',
    };
  }

  const localized = LOCALIZED_GREETINGS[country.code]?.[period];
  const primary = localized || english;

  const langHint =
    languages.length > 0 ? `${languages.slice(0, 2).join(' & ')} mix` : 'Regional & global picks';
  const subtitle = localized && !localized.toLowerCase().includes('good ')
    ? `${english} • ${country.flag} ${country.name} • ${langHint}`
    : `${country.flag} ${country.name} • ${langHint}`;

  return { primary, subtitle };
}

