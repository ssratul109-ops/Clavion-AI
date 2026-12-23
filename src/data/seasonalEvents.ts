export type SeasonalEffectType =
  | 'snowfall'
  | 'fireworks'
  | 'crescent_stars'
  | 'petals'
  | 'blossoms'
  | 'lanterns'
  | 'diyas'
  | 'rain'
  | 'leaves'
  | 'fireflies'
  | 'sparkles';

export type SeasonalBurstStyle =
  | 'firework_grand'
  | 'frost_shatter'
  | 'holiday_ornament'
  | 'crescent_starburst'
  | 'petal_bloom'
  | 'blossom_scatter'
  | 'lantern_ember'
  | 'diya_supernova'
  | 'rain_ripple'
  | 'leaf_swirl'
  | 'crimson_emerald_salute'
  | 'aurora_sparkle';

export interface SeasonalEvent {
  id: string;
  month: number; // 1–12
  monthLabel: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  wish: string;
  dateLabel: string;
  effect: SeasonalEffectType;
  burstStyle: SeasonalBurstStyle;
  accent: string;
  accentSecondary: string;
  /** Rich multi-color palette used for click explosions & ambient accents */
  burstPalette: string[];
  /** Stylish English-only phrases that gently descend and explode when clicked */
  fallingPhrases: string[];
  priority: number; // Higher overrides ambient monthly fallback
  matches?: (date: Date) => boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function ymd(d: Date): { y: number; m: number; day: number; dow: number } {
  return {
    y: d.getFullYear(),
    m: d.getMonth() + 1,
    day: d.getDate(),
    dow: d.getDay(),
  };
}

function inMonthDays(d: Date, month: number, startDay: number, endDay: number): boolean {
  const { m, day } = ymd(d);
  return m === month && day >= startDay && day <= endDay;
}

function inExactDates(d: Date, dates: Record<number, Array<[number, number]>>): boolean {
  const { y, m, day } = ymd(d);
  const ranges = dates[y];
  if (!ranges) return false;
  return ranges.some(([month, start]) => m === month && day === start);
}

function inDateRange(
  d: Date,
  map: Record<number, { m: number; start: number; end: number }>,
): boolean {
  const { y, m, day } = ymd(d);
  const entry = map[y];
  if (!entry) return false;
  return m === entry.m && day >= entry.start && day <= entry.end;
}

function isNthSunday(d: Date, month: number, n: number): boolean {
  const { m, day, dow } = ymd(d);
  if (m !== month || dow !== 0) return false;
  return Math.ceil(day / 7) === n;
}

export const LUNAR_RANGES = {
  lunarNewYear: {
    2026: { m: 2, start: 16, end: 18 },
    2027: { m: 2, start: 5, end: 7 },
    2028: { m: 1, start: 25, end: 27 },
    2029: { m: 2, start: 12, end: 14 },
  },
  eidAlFitr: {
    2026: { m: 3, start: 19, end: 22 },
    2027: { m: 3, start: 9, end: 12 },
    2028: { m: 2, start: 26, end: 29 },
    2029: { m: 2, start: 14, end: 17 },
  },
  eidAlAdha: {
    2026: { m: 5, start: 26, end: 29 },
    2027: { m: 5, start: 16, end: 19 },
    2028: { m: 5, start: 4, end: 7 },
    2029: { m: 4, start: 23, end: 26 },
  },
  durgaPuja: {
    2026: { m: 10, start: 17, end: 21 },
    2027: { m: 10, start: 6, end: 10 },
    2028: { m: 9, start: 24, end: 28 },
    2029: { m: 10, start: 13, end: 17 },
  },
  diwali: {
    2026: { m: 11, start: 7, end: 9 },
    2027: { m: 10, start: 28, end: 30 },
    2028: { m: 10, start: 16, end: 18 },
    2029: { m: 11, start: 4, end: 6 },
  },
  easter: {
    2026: [[4, 5]] as Array<[number, number]>,
    2027: [[3, 28]] as Array<[number, number]>,
    2028: [[4, 16]] as Array<[number, number]>,
    2029: [[4, 1]] as Array<[number, number]>,
  },
};

export const SEASONAL_EVENTS: SeasonalEvent[] = [
  // ================= JANUARY =================
  {
    id: 'happy_new_year',
    month: 1,
    monthLabel: 'January',
    shortLabel: 'New Year',
    title: 'Happy New Year',
    subtitle: 'Fresh chapter · Endless clarity',
    wish: 'Wishing you a brilliant New Year filled with bold ideas, good health, peace, and remarkable achievements.',
    dateLabel: 'Jan 1 – Jan 3',
    effect: 'fireworks',
    burstStyle: 'firework_grand',
    accent: '#D97706',
    accentSecondary: '#2563EB',
    burstPalette: ['#F59E0B', '#FBBF24', '#38BDF8', '#A855F7', '#F43F5E', '#FEF08A'],
    fallingPhrases: [
      'Happy New Year {Y}',
      'Cheers to {Y}',
      'New Beginnings',
      'Dream Bigger',
      'Sparkle & Shine',
      'Hello {Y}',
    ],
    priority: 100,
    matches: (d) => inMonthDays(d, 1, 1, 3),
  },
  {
    id: 'jan_winter_snow',
    month: 1,
    monthLabel: 'January',
    shortLabel: 'Snowfall',
    title: 'Winter Snowfall',
    subtitle: 'Quiet frost · Crisp focus',
    wish: 'May this peaceful winter bring warm moments, sharp focus, and steady momentum for your goals ahead.',
    dateLabel: 'All January',
    effect: 'snowfall',
    burstStyle: 'frost_shatter',
    accent: '#0284C7',
    accentSecondary: '#38BDF8',
    burstPalette: ['#38BDF8', '#7DD3FC', '#BAE6FD', '#0284C7', '#E0F2FE', '#FFFFFF'],
    fallingPhrases: [
      'Let It Snow',
      'Winter Magic',
      'Frost & Clarity',
      'Snowfall {Y}',
      'Quiet Wonder',
      'Stay Cozy',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 1,
  },

  // ================= FEBRUARY =================
  {
    id: 'lunar_new_year',
    month: 2,
    monthLabel: 'February',
    shortLabel: 'Lunar NY',
    title: 'Happy Lunar New Year',
    subtitle: 'Prosperity · Renewal · Joy',
    wish: 'Wishing you abundant prosperity, lasting harmony, and luminous new beginnings this Lunar New Year.',
    dateLabel: 'Lunar New Year',
    effect: 'lanterns',
    burstStyle: 'lantern_ember',
    accent: '#DC2626',
    accentSecondary: '#D97706',
    burstPalette: ['#EF4444', '#F59E0B', '#FBBF24', '#DC2626', '#FDE68A', '#FB7185'],
    fallingPhrases: [
      'Lunar New Year',
      'Prosperity',
      'Good Fortune',
      'Golden Dawn',
      'Rise & Shine',
    ],
    priority: 92,
    matches: (d) => inDateRange(d, LUNAR_RANGES.lunarNewYear),
  },
  {
    id: 'valentines_day',
    month: 2,
    monthLabel: 'February',
    shortLabel: 'Valentine',
    title: 'Happy Valentine’s Day',
    subtitle: 'Kindness · Love · Connection',
    wish: 'Celebrating genuine love, warm friendship, and every quiet act of kindness that makes life brighter.',
    dateLabel: 'Feb 14',
    effect: 'petals',
    burstStyle: 'petal_bloom',
    accent: '#DB2777',
    accentSecondary: '#E11D48',
    burstPalette: ['#EC4899', '#F43F5E', '#FB7185', '#F9A8D4', '#FDE047', '#FFE4E6'],
    fallingPhrases: [
      'Happy Valentine’s',
      'With Love',
      'Kindness Always',
      'Golden Hearts',
      'Forever Warm',
    ],
    priority: 90,
    matches: (d) => inMonthDays(d, 2, 13, 14),
  },
  {
    id: 'ekushey_february',
    month: 2,
    monthLabel: 'February',
    shortLabel: '21 February',
    title: 'International Mother Language Day',
    subtitle: 'Ekushey February · Tribute & Pride',
    wish: 'Honoring the courage of language martyrs and celebrating every mother tongue that preserves human identity.',
    dateLabel: 'Feb 21',
    effect: 'blossoms',
    burstStyle: 'petal_bloom',
    accent: '#DC2626',
    accentSecondary: '#64748B',
    burstPalette: ['#DC2626', '#EF4444', '#FFFFFF', '#E2E8F0', '#991B1B', '#FCA5A5'],
    fallingPhrases: [
      '21 February',
      'Mother Language Day',
      'Eternal Tribute',
      'Voice of Freedom',
      'Honor & Pride',
    ],
    priority: 96,
    matches: (d) => inMonthDays(d, 2, 20, 21),
  },
  {
    id: 'feb_mist_petals',
    month: 2,
    monthLabel: 'February',
    shortLabel: 'Early Spring',
    title: 'Breeze of Spring',
    subtitle: 'Warm days · Fresh energy',
    wish: 'As winter softens into spring, may fresh curiosity and calm confidence brighten your every endeavor.',
    dateLabel: 'All February',
    effect: 'blossoms',
    burstStyle: 'blossom_scatter',
    accent: '#EC4899',
    accentSecondary: '#F59E0B',
    burstPalette: ['#F472B6', '#F9A8D4', '#FBBF24', '#FDE68A', '#FB7185'],
    fallingPhrases: [
      'Hello Spring',
      'Soft Petals',
      'Fresh Energy',
      'Golden Breeze',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 2,
  },

  // ================= MARCH =================
  {
    id: 'womens_day',
    month: 3,
    monthLabel: 'March',
    shortLabel: 'Women’s Day',
    title: 'Happy Women’s Day',
    subtitle: 'Strength · Wisdom · Equality',
    wish: 'Honoring the brilliance, resilience, and leadership of women shaping a fairer, brighter world every day.',
    dateLabel: 'Mar 8',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#9333EA',
    accentSecondary: '#D97706',
    burstPalette: ['#A855F7', '#C084FC', '#F59E0B', '#EC4899', '#E9D5FF'],
    fallingPhrases: [
      'Happy Women’s Day',
      'Bold & Brilliant',
      'Lead With Grace',
      'Inspire Equality',
    ],
    priority: 88,
    matches: (d) => inMonthDays(d, 3, 8, 8),
  },
  {
    id: 'eid_ul_fitr',
    month: 3,
    monthLabel: 'March',
    shortLabel: 'Eid-ul-Fitr',
    title: 'Eid Mubarak',
    subtitle: 'Peace · Gratitude · Blessings',
    wish: 'Wishing you and your loved ones a joyous Eid-ul-Fitr filled with serenity, gratitude, laughter, and endless blessings.',
    dateLabel: 'Eid-ul-Fitr',
    effect: 'crescent_stars',
    burstStyle: 'crescent_starburst',
    accent: '#D97706',
    accentSecondary: '#059669',
    burstPalette: ['#F59E0B', '#FBBF24', '#10B981', '#34D399', '#FEF08A', '#FFFFFF'],
    fallingPhrases: [
      'Eid Mubarak',
      'Blessed Eid',
      'Peace & Joy',
      'Starlight Blessings',
      'Eid-ul-Fitr',
    ],
    priority: 99,
    matches: (d) => inDateRange(d, LUNAR_RANGES.eidAlFitr),
  },
  {
    id: 'bd_independence_day',
    month: 3,
    monthLabel: 'March',
    shortLabel: '26 March',
    title: 'Happy Independence Day',
    subtitle: 'Bangladesh · Freedom & Pride',
    wish: 'Paying tribute to the spirit of independence and wishing Bangladesh enduring progress, unity, and dignity.',
    dateLabel: 'Mar 26',
    effect: 'fireworks',
    burstStyle: 'crimson_emerald_salute',
    accent: '#059669',
    accentSecondary: '#DC2626',
    burstPalette: ['#10B981', '#059669', '#EF4444', '#DC2626', '#FBBF24', '#FFFFFF'],
    fallingPhrases: [
      'Independence Day',
      '26 March',
      'Red & Green',
      'Spirit of Freedom',
      'Bangladesh',
    ],
    priority: 96,
    matches: (d) => inMonthDays(d, 3, 25, 26),
  },
  {
    id: 'mar_spring_bloom',
    month: 3,
    monthLabel: 'March',
    shortLabel: 'Spring',
    title: 'Spring Renewal',
    subtitle: 'Clear skies · Creative bloom',
    wish: 'May this crisp spring season unlock fresh ideas, healthy habits, and inspiring momentum.',
    dateLabel: 'All March',
    effect: 'blossoms',
    burstStyle: 'blossom_scatter',
    accent: '#EC4899',
    accentSecondary: '#10B981',
    burstPalette: ['#F472B6', '#FBCFE8', '#34D399', '#FBBF24', '#A78BFA'],
    fallingPhrases: [
      'Spring Renewal',
      'In Full Bloom',
      'Clear Skies',
      'Fresh Chapter',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 3,
  },

  // ================= APRIL =================
  {
    id: 'easter',
    month: 4,
    monthLabel: 'April',
    shortLabel: 'Easter',
    title: 'Happy Easter',
    subtitle: 'Hope · Renewal · Light',
    wish: 'Wishing you a peaceful Easter filled with warmth, renewed hope, and joyful moments with loved ones.',
    dateLabel: 'Easter Sunday',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#D97706',
    accentSecondary: '#3B82F6',
    burstPalette: ['#FBBF24', '#60A5FA', '#F472B6', '#34D399', '#FEF08A'],
    fallingPhrases: [
      'Happy Easter',
      'Hope & Light',
      'Spring Joy',
      'Renewed Grace',
    ],
    priority: 86,
    matches: (d) => inExactDates(d, LUNAR_RANGES.easter),
  },
  {
    id: 'pohela_boishakh',
    month: 4,
    monthLabel: 'April',
    shortLabel: 'Noboborsho',
    title: 'Happy Bengali New Year',
    subtitle: 'Pohela Boishakh · Joy & Tradition',
    wish: 'Wishing you a vibrant Bengali New Year overflowing with music, joy, prosperity, and fearless creativity.',
    dateLabel: 'Apr 14',
    effect: 'petals',
    burstStyle: 'petal_bloom',
    accent: '#DC2626',
    accentSecondary: '#D97706',
    burstPalette: ['#DC2626', '#F59E0B', '#FBBF24', '#FFFFFF', '#FB7185', '#EA580C'],
    fallingPhrases: [
      'Pohela Boishakh',
      'Bengali New Year',
      'Colors of Joy',
      'Happy Noboborsho',
      'Fresh Horizons',
    ],
    priority: 98,
    matches: (d) => inMonthDays(d, 4, 13, 15),
  },
  {
    id: 'earth_day',
    month: 4,
    monthLabel: 'April',
    shortLabel: 'Earth Day',
    title: 'Happy Earth Day',
    subtitle: 'Stewardship · Clean Future',
    wish: 'Small mindful choices today protect the skies, rivers, and forests for generations tomorrow.',
    dateLabel: 'Apr 22',
    effect: 'leaves',
    burstStyle: 'leaf_swirl',
    accent: '#059669',
    accentSecondary: '#0284C7',
    burstPalette: ['#10B981', '#34D399', '#38BDF8', '#A3E635', '#FDE047'],
    fallingPhrases: [
      'Happy Earth Day',
      'Keep It Green',
      'Clean Future',
      'Protect Nature',
    ],
    priority: 85,
    matches: (d) => inMonthDays(d, 4, 22, 22),
  },
  {
    id: 'apr_blossoms',
    month: 4,
    monthLabel: 'April',
    shortLabel: 'Blossoms',
    title: 'Cherry Blossom Breeze',
    subtitle: 'Warm horizons · Fresh start',
    wish: 'Embrace the vibrant energy of April with curiosity, balance, and purposeful action.',
    dateLabel: 'All April',
    effect: 'blossoms',
    burstStyle: 'blossom_scatter',
    accent: '#DB2777',
    accentSecondary: '#F472B6',
    burstPalette: ['#F472B6', '#F9A8D4', '#FBCFE8', '#FFFFFF', '#FBBF24'],
    fallingPhrases: [
      'Cherry Blossoms',
      'April Bloom',
      'Warm Horizons',
      'Pure Elegance',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 4,
  },

  // ================= MAY =================
  {
    id: 'may_day',
    month: 5,
    monthLabel: 'May',
    shortLabel: 'May Day',
    title: 'Happy May Day',
    subtitle: 'Respect · Dignity · Craft',
    wish: 'Honoring the dedication, skill, and resilience of every worker building our shared world.',
    dateLabel: 'May 1',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#D97706',
    accentSecondary: '#DC2626',
    burstPalette: ['#F59E0B', '#EF4444', '#FBBF24', '#FB923C', '#FEF08A'],
    fallingPhrases: [
      'Happy May Day',
      'Dignity of Craft',
      'Respect & Strength',
      'Build Tomorrow',
    ],
    priority: 85,
    matches: (d) => inMonthDays(d, 5, 1, 1),
  },
  {
    id: 'mothers_day',
    month: 5,
    monthLabel: 'May',
    shortLabel: 'Mother’s Day',
    title: 'Happy Mother’s Day',
    subtitle: 'Unconditional love · Gratitude',
    wish: 'Thank you to every mother whose quiet strength, wisdom, and care light the path for us all.',
    dateLabel: '2nd Sunday of May',
    effect: 'petals',
    burstStyle: 'petal_bloom',
    accent: '#E11D48',
    accentSecondary: '#F59E0B',
    burstPalette: ['#F43F5E', '#FB7185', '#FBCFE8', '#FBBF24', '#FFFFFF'],
    fallingPhrases: [
      'Happy Mother’s Day',
      'Endless Gratitude',
      'Pure Love',
      'Thank You Mom',
    ],
    priority: 88,
    matches: (d) => isNthSunday(d, 5, 2),
  },
  {
    id: 'eid_ul_adha',
    month: 5,
    monthLabel: 'May',
    shortLabel: 'Eid-ul-Adha',
    title: 'Eid-ul-Adha Mubarak',
    subtitle: 'Sacrifice · Compassion · Peace',
    wish: 'May this blessed Eid-ul-Adha bring peace to your home, compassion to every heart, and lasting abundance.',
    dateLabel: 'Eid-ul-Adha',
    effect: 'crescent_stars',
    burstStyle: 'crescent_starburst',
    accent: '#059669',
    accentSecondary: '#D97706',
    burstPalette: ['#10B981', '#F59E0B', '#34D399', '#FBBF24', '#FEF08A', '#FFFFFF'],
    fallingPhrases: [
      'Eid Mubarak',
      'Eid-ul-Adha',
      'Peace & Grace',
      'Abundant Blessings',
      'Warm Harmony',
    ],
    priority: 99,
    matches: (d) => inDateRange(d, LUNAR_RANGES.eidAlAdha),
  },
  {
    id: 'may_golden_fireflies',
    month: 5,
    monthLabel: 'May',
    shortLabel: 'Warm Glow',
    title: 'Golden Summer Dusk',
    subtitle: 'Bright ambitions · Steady pace',
    wish: 'May warm days and quiet evenings fuel your most thoughtful breakthroughs this May.',
    dateLabel: 'All May',
    effect: 'fireflies',
    burstStyle: 'diya_supernova',
    accent: '#D97706',
    accentSecondary: '#FBBF24',
    burstPalette: ['#F59E0B', '#FBBF24', '#FDE047', '#FB923C', '#FEF9C3'],
    fallingPhrases: [
      'Golden Dusk',
      'Bright Ambition',
      'Summer Glow',
      'Steady Momentum',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 5,
  },

  // ================= JUNE =================
  {
    id: 'fathers_day',
    month: 6,
    monthLabel: 'June',
    shortLabel: 'Father’s Day',
    title: 'Happy Father’s Day',
    subtitle: 'Guidance · Courage · Care',
    wish: 'Celebrating every father and mentor whose steady support gives us courage to dream big.',
    dateLabel: '3rd Sunday of June',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#2563EB',
    accentSecondary: '#60A5FA',
    burstPalette: ['#2563EB', '#38BDF8', '#93C5FD', '#F59E0B', '#E0F2FE'],
    fallingPhrases: [
      'Happy Father’s Day',
      'True Guidance',
      'Quiet Strength',
      'Thank You Dad',
    ],
    priority: 86,
    matches: (d) => isNthSunday(d, 6, 3),
  },
  {
    id: 'jun_monsoon_rain',
    month: 6,
    monthLabel: 'June',
    shortLabel: 'Monsoon',
    title: 'Monsoon Serenity',
    subtitle: 'Soft rain · Deep thinking',
    wish: 'Let the calm rhythm of the June rains wash away noise and clear space for brilliant ideas.',
    dateLabel: 'All June',
    effect: 'rain',
    burstStyle: 'rain_ripple',
    accent: '#0284C7',
    accentSecondary: '#64748B',
    burstPalette: ['#38BDF8', '#7DD3FC', '#0EA5E9', '#BAE6FD', '#FFFFFF'],
    fallingPhrases: [
      'Monsoon Calm',
      'Silver Rain',
      'Deep Focus',
      'Quiet Skies',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 6,
  },

  // ================= JULY =================
  {
    id: 'jul_midyear_rain',
    month: 7,
    monthLabel: 'July',
    shortLabel: 'Mid-Year Rain',
    title: 'Mid-Year Momentum',
    subtitle: 'Halfway mark · Clear horizon',
    wish: 'Pause to honor how far you have come this year—and step boldly into the second half.',
    dateLabel: 'All July',
    effect: 'rain',
    burstStyle: 'rain_ripple',
    accent: '#2563EB',
    accentSecondary: '#38BDF8',
    burstPalette: ['#60A5FA', '#38BDF8', '#93C5FD', '#BAE6FD', '#FFFFFF'],
    fallingPhrases: [
      'Mid-Year Spark',
      'Clear Horizon',
      'Keep Building',
      'Rain & Clarity',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 7,
  },

  // ================= AUGUST =================
  {
    id: 'youth_day',
    month: 8,
    monthLabel: 'August',
    shortLabel: 'Youth Day',
    title: 'International Youth Day',
    subtitle: 'Curiosity · Innovation · Future',
    wish: 'To every young builder and dreamer: your ideas have the power to reshape tomorrow.',
    dateLabel: 'Aug 12',
    effect: 'sparkles',
    burstStyle: 'firework_grand',
    accent: '#0284C7',
    accentSecondary: '#7C3AED',
    burstPalette: ['#0EA5E9', '#8B5CF6', '#38BDF8', '#F472B6', '#FBBF24'],
    fallingPhrases: [
      'Youth Power',
      'Shape Tomorrow',
      'Stay Curious',
      'Think Bold',
    ],
    priority: 82,
    matches: (d) => inMonthDays(d, 8, 12, 12),
  },
  {
    id: 'aug_fireflies',
    month: 8,
    monthLabel: 'August',
    shortLabel: 'Late Summer',
    title: 'Late Summer Lights',
    subtitle: 'Clear skies · Quiet brilliance',
    wish: 'Carry light into every challenge you solve this August—calm craft always outlasts haste.',
    dateLabel: 'All August',
    effect: 'fireflies',
    burstStyle: 'aurora_sparkle',
    accent: '#D97706',
    accentSecondary: '#0284C7',
    burstPalette: ['#FBBF24', '#38BDF8', '#FDE047', '#93C5FD', '#FFFFFF'],
    fallingPhrases: [
      'Golden Nights',
      'Quiet Brilliance',
      'Summer Drift',
      'Pure Light',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 8,
  },

  // ================= SEPTEMBER =================
  {
    id: 'teachers_day',
    month: 9,
    monthLabel: 'September',
    shortLabel: 'Teachers’ Day',
    title: 'Happy Teachers’ Day',
    subtitle: 'Wisdom · Patience · Mentorship',
    wish: 'Grateful to every teacher and mentor who sparked curiosity and believed in our potential.',
    dateLabel: 'Sep 5',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#4F46E5',
    accentSecondary: '#D97706',
    burstPalette: ['#6366F1', '#818CF8', '#F59E0B', '#FBBF24', '#E0E7FF'],
    fallingPhrases: [
      'Happy Teachers’ Day',
      'Light of Wisdom',
      'Forever Grateful',
      'Inspire Minds',
    ],
    priority: 84,
    matches: (d) => inMonthDays(d, 9, 5, 5),
  },
  {
    id: 'peace_day',
    month: 9,
    monthLabel: 'September',
    shortLabel: 'Peace Day',
    title: 'World Peace Day',
    subtitle: 'Empathy · Harmony · Respect',
    wish: 'May understanding triumph over division, and may every conversation move us closer to peace.',
    dateLabel: 'Sep 21',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#0284C7',
    accentSecondary: '#64748B',
    burstPalette: ['#38BDF8', '#BAE6FD', '#FFFFFF', '#94A3B8', '#FDE68A'],
    fallingPhrases: [
      'World Peace Day',
      'Choose Empathy',
      'Harmony Always',
      'Kindness Wins',
    ],
    priority: 84,
    matches: (d) => inMonthDays(d, 9, 21, 21),
  },
  {
    id: 'sep_autumn_drift',
    month: 9,
    monthLabel: 'September',
    shortLabel: 'Early Autumn',
    title: 'Autumn Clarity',
    subtitle: 'Fresh chapters · Crisp focus',
    wish: 'September invites focus and renewal. Pick what truly matters and build it beautifully.',
    dateLabel: 'All September',
    effect: 'sparkles',
    burstStyle: 'aurora_sparkle',
    accent: '#2563EB',
    accentSecondary: '#7C3AED',
    burstPalette: ['#60A5FA', '#A78BFA', '#38BDF8', '#FDE68A', '#FFFFFF'],
    fallingPhrases: [
      'Autumn Clarity',
      'Crisp Focus',
      'Fresh Chapter',
      'Build Smart',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 9,
  },

  // ================= OCTOBER =================
  {
    id: 'durga_puja',
    month: 10,
    monthLabel: 'October',
    shortLabel: 'Durga Puja',
    title: 'Happy Durga Puja',
    subtitle: 'Festival of Courage · Light Over Darkness',
    wish: 'Wishing you and your family joyous festivities, courage, warmth, and abundant blessings this Durga Puja.',
    dateLabel: 'Durga Puja',
    effect: 'lanterns',
    burstStyle: 'lantern_ember',
    accent: '#DC2626',
    accentSecondary: '#D97706',
    burstPalette: ['#EF4444', '#F59E0B', '#FBBF24', '#FB7185', '#FEF08A', '#DC2626'],
    fallingPhrases: [
      'Happy Durga Puja',
      'Festival of Joy',
      'Light & Courage',
      'Autumn Grace',
      'Blessings Always',
    ],
    priority: 97,
    matches: (d) => inDateRange(d, LUNAR_RANGES.durgaPuja),
  },
  {
    id: 'halloween',
    month: 10,
    monthLabel: 'October',
    shortLabel: 'Halloween',
    title: 'Happy Halloween',
    subtitle: 'Amber glow · Playful wonder',
    wish: 'Enjoy a cozy, spark-filled Halloween evening full of creativity, mystery, and good company.',
    dateLabel: 'Oct 30 – Oct 31',
    effect: 'fireflies',
    burstStyle: 'lantern_ember',
    accent: '#EA580C',
    accentSecondary: '#9333EA',
    burstPalette: ['#F97316', '#A855F7', '#FBBF24', '#C084FC', '#EA580C'],
    fallingPhrases: [
      'Happy Halloween',
      'Midnight Magic',
      'Amber Glow',
      'Spooky Wonder',
    ],
    priority: 86,
    matches: (d) => inMonthDays(d, 10, 30, 31),
  },
  {
    id: 'oct_autumn_leaves',
    month: 10,
    monthLabel: 'October',
    shortLabel: 'Autumn Leaves',
    title: 'Golden Autumn',
    subtitle: 'Warm hues · Quiet reflection',
    wish: 'As golden leaves drift softly by, savor progress made and prepare boldly for winter milestones.',
    dateLabel: 'All October',
    effect: 'leaves',
    burstStyle: 'leaf_swirl',
    accent: '#EA580C',
    accentSecondary: '#D97706',
    burstPalette: ['#EA580C', '#F97316', '#F59E0B', '#FBBF24', '#DC2626'],
    fallingPhrases: [
      'Golden Autumn',
      'Falling Leaves',
      'Warm Hues',
      'Cozy Season',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 10,
  },

  // ================= NOVEMBER =================
  {
    id: 'diwali',
    month: 11,
    monthLabel: 'November',
    shortLabel: 'Diwali',
    title: 'Happy Diwali',
    subtitle: 'Festival of Lights · Prosperity',
    wish: 'May the glow of Diwali illuminate your home with joy, good health, warmth, and enduring success.',
    dateLabel: 'Diwali',
    effect: 'diyas',
    burstStyle: 'diya_supernova',
    accent: '#D97706',
    accentSecondary: '#E11D48',
    burstPalette: ['#F59E0B', '#FBBF24', '#FEF08A', '#FB7185', '#F97316', '#FFFFFF'],
    fallingPhrases: [
      'Happy Diwali',
      'Festival of Lights',
      'Radiant Joy',
      'Golden Glow',
      'Shine Bright',
    ],
    priority: 97,
    matches: (d) => inDateRange(d, LUNAR_RANGES.diwali),
  },
  {
    id: 'nov_golden_leaves',
    month: 11,
    monthLabel: 'November',
    shortLabel: 'Autumn',
    title: 'Crisp November',
    subtitle: 'Gratitude · Deep craft',
    wish: 'May November reward your patience and turn thoughtful plans into lasting wins.',
    dateLabel: 'All November',
    effect: 'leaves',
    burstStyle: 'leaf_swirl',
    accent: '#D97706',
    accentSecondary: '#EA580C',
    burstPalette: ['#D97706', '#F59E0B', '#F97316', '#FBBF24', '#B45309'],
    fallingPhrases: [
      'Crisp November',
      'Gratitude Always',
      'Golden Calm',
      'Deep Craft',
    ],
    priority: 10,
    matches: (d) => ymd(d).m === 11,
  },

  // ================= DECEMBER =================
  {
    id: 'bd_victory_day',
    month: 12,
    monthLabel: 'December',
    shortLabel: '16 Dec',
    title: 'Happy Victory Day',
    subtitle: '16 December · Honor & Glory',
    wish: 'Remembering our heroes with deep respect on Victory Day and wishing Bangladesh peace and excellence.',
    dateLabel: 'Dec 16',
    effect: 'fireworks',
    burstStyle: 'crimson_emerald_salute',
    accent: '#059669',
    accentSecondary: '#DC2626',
    burstPalette: ['#10B981', '#059669', '#EF4444', '#DC2626', '#FBBF24', '#FFFFFF'],
    fallingPhrases: [
      'Happy Victory Day',
      '16 December',
      'Honor & Glory',
      'Red & Green',
      'Pride Forever',
    ],
    priority: 97,
    matches: (d) => inMonthDays(d, 12, 15, 16),
  },
  {
    id: 'merry_christmas',
    month: 12,
    monthLabel: 'December',
    shortLabel: 'Christmas',
    title: 'Merry Christmas',
    subtitle: 'Snowfall · Warmth · Goodwill',
    wish: 'Wishing you a magical Christmas surrounded by warmth, laughter, snowfall, and peaceful moments.',
    dateLabel: 'Dec 24 – Dec 25',
    effect: 'snowfall',
    burstStyle: 'holiday_ornament',
    accent: '#DC2626',
    accentSecondary: '#16A34A',
    burstPalette: ['#DC2626', '#16A34A', '#F59E0B', '#FBBF24', '#FFFFFF', '#BAE6FD'],
    fallingPhrases: [
      'Merry Christmas',
      'Season’s Greetings',
      'Joy & Peace',
      'Snowy Magic',
      'Warm Wishes',
    ],
    priority: 98,
    matches: (d) => inMonthDays(d, 12, 24, 25),
  },
  {
    id: 'new_years_eve',
    month: 12,
    monthLabel: 'December',
    shortLabel: 'New Year Eve',
    title: 'Welcome New Year',
    subtitle: 'Final sparkle · Welcome tomorrow',
    wish: 'As the final nights of the year shimmer by, here is to bold dreams and unforgettable breakthroughs in the year ahead.',
    dateLabel: 'Dec 29 – Dec 31',
    effect: 'fireworks',
    burstStyle: 'firework_grand',
    accent: '#D97706',
    accentSecondary: '#2563EB',
    burstPalette: ['#F59E0B', '#FBBF24', '#38BDF8', '#A855F7', '#F43F5E', '#FEF08A'],
    fallingPhrases: [
      'Welcome {NEXT_Y}',
      'Happy New Year {NEXT_Y}',
      'Countdown to {NEXT_Y}',
      'Sparkle Tonight',
      'Golden Moments',
    ],
    priority: 99,
    matches: (d) => inMonthDays(d, 12, 29, 31),
  },
  {
    id: 'dec_winter_snowfall',
    month: 12,
    monthLabel: 'December',
    shortLabel: 'Snowfall',
    title: 'Winter Snowfall',
    subtitle: 'Holiday season · Gentle snow',
    wish: 'Enjoy the calm magic of falling snow this December—reflect deeply, rest well, and dream big for the New Year.',
    dateLabel: 'All December',
    effect: 'snowfall',
    burstStyle: 'frost_shatter',
    accent: '#0284C7',
    accentSecondary: '#38BDF8',
    burstPalette: ['#38BDF8', '#7DD3FC', '#BAE6FD', '#0284C7', '#E0F2FE', '#FFFFFF'],
    fallingPhrases: [
      'Happy New Year {NEXT_Y}',
      'Winter Snowfall',
      'Let It Snow',
      'December Magic',
      'Hello {NEXT_Y}',
      'Frost & Wonder',
    ],
    priority: 20,
    matches: (d) => ymd(d).m === 12,
  },
];

/**
 * Resolves the highest-priority active seasonal event for the given date.
 * Automatically swaps at midnight for holidays, lunar festivals, and month changes.
 */
export function resolveActiveSeasonalEvent(now: Date = new Date()): SeasonalEvent {
  const matches = SEASONAL_EVENTS.filter((ev) => (ev.matches ? ev.matches(now) : false));
  if (matches.length === 0) {
    const month = now.getMonth() + 1;
    const byMonth = SEASONAL_EVENTS.find((ev) => ev.month === month);
    return byMonth || SEASONAL_EVENTS[SEASONAL_EVENTS.length - 1];
  }
  matches.sort((a, b) => b.priority - a.priority);
  return matches[0];
}

export function formatSeasonalTitle(event: SeasonalEvent, now: Date = new Date()): string {
  const y = now.getFullYear();
  if (event.id === 'happy_new_year') return `Happy New Year ${y}`;
  if (event.id === 'new_years_eve') return `Welcome ${y + 1}`;
  if (event.id === 'dec_winter_snowfall' || event.id === 'jan_winter_snow') {
    return `${event.title} ${y}`;
  }
  return event.title;
}

export function formatFallingPhrases(event: SeasonalEvent, now: Date = new Date()): string[] {
  const y = now.getFullYear();
  return event.fallingPhrases.map((p) =>
    p.replaceAll('{Y}', String(y)).replaceAll('{NEXT_Y}', String(y + 1)),
  );
}

/** Returns curated events grouped by calendar month (1..12) for the 12-Month Calendar browser. */
export function getEventsByMonth(): Array<{ month: number; label: string; events: SeasonalEvent[] }> {
  return MONTH_NAMES.map((label, idx) => {
    const month = idx + 1;
    const events = SEASONAL_EVENTS.filter((ev) => ev.month === month).sort(
      (a, b) => b.priority - a.priority,
    );
    return { month, label, events };
  });
}

export function getSeasonalDateKey(now: Date = new Date()): string {
  const { y, m, day } = ymd(now);
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
