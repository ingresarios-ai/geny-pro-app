export interface CountryOption {
  iso2: string;
  name: string;
  dialCode: string;
  flag: string;
  featured?: boolean;
  aliases?: string[];
}

export interface DialCodeOption {
  dialCode: string;
  label: string;
  shortLabel: string;
  flag: string;
  iso2List: string[];
}

export const COUNTRIES: CountryOption[] = [
  // ---- Principales (LATAM, EE.UU., España, Canadá) ----
  {
    iso2: 'MX',
    name: 'México',
    dialCode: '+52',
    flag: '🇲🇽',
    featured: true,
    aliases: ['mexico', 'mejico', 'mex'],
  },
  {
    iso2: 'US',
    name: 'Estados Unidos',
    dialCode: '+1',
    flag: '🇺🇸',
    featured: true,
    aliases: ['usa', 'eeuu', 'ee.uu.', 'united states', 'estados unidos de america', 'u.s.a.'],
  },
  {
    iso2: 'CO',
    name: 'Colombia',
    dialCode: '+57',
    flag: '🇨🇴',
    featured: true,
    aliases: ['col'],
  },
  {
    iso2: 'ES',
    name: 'España',
    dialCode: '+34',
    flag: '🇪🇸',
    featured: true,
    aliases: ['spain', 'espana', 'esp'],
  },
  {
    iso2: 'AR',
    name: 'Argentina',
    dialCode: '+54',
    flag: '🇦🇷',
    featured: true,
    aliases: ['arg'],
  },
  {
    iso2: 'CL',
    name: 'Chile',
    dialCode: '+56',
    flag: '🇨🇱',
    featured: true,
    aliases: ['chl'],
  },
  {
    iso2: 'PE',
    name: 'Perú',
    dialCode: '+51',
    flag: '🇵🇪',
    featured: true,
    aliases: ['peru', 'per'],
  },
  {
    iso2: 'EC',
    name: 'Ecuador',
    dialCode: '+593',
    flag: '🇪🇨',
    featured: true,
    aliases: ['ecu'],
  },
  {
    iso2: 'VE',
    name: 'Venezuela',
    dialCode: '+58',
    flag: '🇻🇪',
    featured: true,
    aliases: ['ven'],
  },
  {
    iso2: 'GT',
    name: 'Guatemala',
    dialCode: '+502',
    flag: '🇬🇹',
    featured: true,
    aliases: ['gtm'],
  },
  {
    iso2: 'CR',
    name: 'Costa Rica',
    dialCode: '+506',
    flag: '🇨🇷',
    featured: true,
    aliases: ['cri'],
  },
  {
    iso2: 'PA',
    name: 'Panamá',
    dialCode: '+507',
    flag: '🇵🇦',
    featured: true,
    aliases: ['panama', 'pan'],
  },
  {
    iso2: 'DO',
    name: 'República Dominicana',
    dialCode: '+1',
    flag: '🇩🇴',
    featured: true,
    aliases: ['republica dominicana', 'dominican republic', 'rd', 'dom'],
  },
  {
    iso2: 'PR',
    name: 'Puerto Rico',
    dialCode: '+1',
    flag: '🇵🇷',
    featured: true,
    aliases: ['pri'],
  },
  {
    iso2: 'SV',
    name: 'El Salvador',
    dialCode: '+503',
    flag: '🇸🇻',
    featured: true,
    aliases: ['slv'],
  },
  {
    iso2: 'HN',
    name: 'Honduras',
    dialCode: '+504',
    flag: '🇭🇳',
    featured: true,
    aliases: ['hnd'],
  },
  {
    iso2: 'NI',
    name: 'Nicaragua',
    dialCode: '+505',
    flag: '🇳🇮',
    featured: true,
    aliases: ['nic'],
  },
  {
    iso2: 'UY',
    name: 'Uruguay',
    dialCode: '+598',
    flag: '🇺🇾',
    featured: true,
    aliases: ['ury'],
  },
  {
    iso2: 'PY',
    name: 'Paraguay',
    dialCode: '+595',
    flag: '🇵🇾',
    featured: true,
    aliases: ['pry'],
  },
  {
    iso2: 'BO',
    name: 'Bolivia',
    dialCode: '+591',
    flag: '🇧🇴',
    featured: true,
    aliases: ['bol'],
  },
  {
    iso2: 'BR',
    name: 'Brasil',
    dialCode: '+55',
    flag: '🇧🇷',
    featured: true,
    aliases: ['brazil', 'bra'],
  },
  {
    iso2: 'CA',
    name: 'Canadá',
    dialCode: '+1',
    flag: '🇨🇦',
    featured: true,
    aliases: ['canada', 'can'],
  },

  // ---- Otros países ----
  {
    iso2: 'DE',
    name: 'Alemania',
    dialCode: '+49',
    flag: '🇩🇪',
    aliases: ['germany', 'deutschland'],
  },
  {
    iso2: 'AU',
    name: 'Australia',
    dialCode: '+61',
    flag: '🇦🇺',
  },
  {
    iso2: 'AT',
    name: 'Austria',
    dialCode: '+43',
    flag: '🇦🇹',
  },
  {
    iso2: 'BE',
    name: 'Bélgica',
    dialCode: '+32',
    flag: '🇧🇪',
    aliases: ['belgica', 'belgium'],
  },
  {
    iso2: 'CU',
    name: 'Cuba',
    dialCode: '+53',
    flag: '🇨🇺',
  },
  {
    iso2: 'DK',
    name: 'Dinamarca',
    dialCode: '+45',
    flag: '🇩🇰',
    aliases: ['denmark'],
  },
  {
    iso2: 'AE',
    name: 'Emiratos Árabes Unidos',
    dialCode: '+971',
    flag: '🇦🇪',
    aliases: ['uae', 'emiratos arabes', 'dubai'],
  },
  {
    iso2: 'FR',
    name: 'Francia',
    dialCode: '+33',
    flag: '🇫🇷',
    aliases: ['france'],
  },
  {
    iso2: 'IE',
    name: 'Irlanda',
    dialCode: '+353',
    flag: '🇮🇪',
    aliases: ['ireland'],
  },
  {
    iso2: 'IL',
    name: 'Israel',
    dialCode: '+972',
    flag: '🇮🇱',
  },
  {
    iso2: 'IT',
    name: 'Italia',
    dialCode: '+39',
    flag: '🇮🇹',
    aliases: ['italy'],
  },
  {
    iso2: 'JP',
    name: 'Japón',
    dialCode: '+81',
    flag: '🇯🇵',
    aliases: ['japon', 'japan'],
  },
  {
    iso2: 'NO',
    name: 'Noruega',
    dialCode: '+47',
    flag: '🇳🇴',
    aliases: ['norway'],
  },
  {
    iso2: 'NZ',
    name: 'Nueva Zelanda',
    dialCode: '+64',
    flag: '🇳🇿',
    aliases: ['new zealand'],
  },
  {
    iso2: 'NL',
    name: 'Países Bajos',
    dialCode: '+31',
    flag: '🇳🇱',
    aliases: ['paises bajos', 'holanda', 'netherlands'],
  },
  {
    iso2: 'PL',
    name: 'Polonia',
    dialCode: '+48',
    flag: '🇵🇱',
    aliases: ['poland'],
  },
  {
    iso2: 'PT',
    name: 'Portugal',
    dialCode: '+351',
    flag: '🇵🇹',
  },
  {
    iso2: 'GB',
    name: 'Reino Unido',
    dialCode: '+44',
    flag: '🇬🇧',
    aliases: ['uk', 'united kingdom', 'inglaterra', 'england', 'gran bretana'],
  },
  {
    iso2: 'SE',
    name: 'Suecia',
    dialCode: '+46',
    flag: '🇸🇪',
    aliases: ['sweden'],
  },
  {
    iso2: 'CH',
    name: 'Suiza',
    dialCode: '+41',
    flag: '🇨🇭',
    aliases: ['switzerland'],
  },
];

export const FEATURED_COUNTRIES = COUNTRIES.filter((c) => c.featured);
export const OTHER_COUNTRIES = COUNTRIES.filter((c) => !c.featured);

export const VALID_DIAL_CODES = new Set<string>(COUNTRIES.map((c) => c.dialCode));

// Unique dial-code options ordered with featured codes first for fast picking.
export const DIAL_CODE_OPTIONS: DialCodeOption[] = (() => {
  const map = new Map<string, CountryOption[]>();
  for (const c of COUNTRIES) {
    const arr = map.get(c.dialCode) || [];
    arr.push(c);
    map.set(c.dialCode, arr);
  }
  const list: DialCodeOption[] = [];
  for (const [dialCode, group] of map.entries()) {
    const primary = group[0];
    if (dialCode === '+1') {
      list.push({
        dialCode,
        flag: '🇺🇸',
        shortLabel: '🇺🇸 +1',
        label: '🇺🇸 +1 (EE.UU. / CA / PR / RD)',
        iso2List: group.map((g) => g.iso2),
      });
    } else {
      list.push({
        dialCode,
        flag: primary.flag,
        shortLabel: `${primary.flag} ${dialCode}`,
        label: `${primary.flag} ${dialCode} (${primary.iso2})`,
        iso2List: group.map((g) => g.iso2),
      });
    }
  }
  return list;
})();

const SORTED_DIAL_CODES_DESC = Array.from(VALID_DIAL_CODES).sort(
  (a, b) => b.length - a.length
);

function normalizeKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findCountryByIso2(iso2?: string | null): CountryOption | null {
  const code = String(iso2 || '').trim().toUpperCase();
  if (!code || code === 'XX' || code === 'T1') return null;
  return COUNTRIES.find((c) => c.iso2 === code) || null;
}

export function resolveCountry(raw?: string | null): CountryOption | null {
  const key = normalizeKey(String(raw || ''));
  if (!key) return null;
  for (const c of COUNTRIES) {
    if (c.iso2.toLowerCase() === key) return c;
    if (normalizeKey(c.name) === key) return c;
    if (c.aliases?.some((a) => normalizeKey(a) === key)) return c;
  }
  return null;
}

const TIMEZONE_TO_ISO2: Record<string, string> = {
  // México
  'America/Mexico_City': 'MX',
  'America/Cancun': 'MX',
  'America/Merida': 'MX',
  'America/Monterrey': 'MX',
  'America/Matamoros': 'MX',
  'America/Mazatlan': 'MX',
  'America/Chihuahua': 'MX',
  'America/Ciudad_Juarez': 'MX',
  'America/Ojinaga': 'MX',
  'America/Hermosillo': 'MX',
  'America/Tijuana': 'MX',
  'America/Bahia_Banderas': 'MX',
  // EE.UU.
  'America/New_York': 'US',
  'America/Detroit': 'US',
  'America/Kentucky/Louisville': 'US',
  'America/Kentucky/Monticello': 'US',
  'America/Indiana/Indianapolis': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Boise': 'US',
  'America/Phoenix': 'US',
  'America/Los_Angeles': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  // Canadá
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/Montreal': 'CA',
  // LATAM & Caribe
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'America/Punta_Arenas': 'CL',
  'America/Guayaquil': 'EC',
  'America/Caracas': 'VE',
  'America/Guatemala': 'GT',
  'America/Costa_Rica': 'CR',
  'America/Panama': 'PA',
  'America/Santo_Domingo': 'DO',
  'America/Puerto_Rico': 'PR',
  'America/El_Salvador': 'SV',
  'America/Tegucigalpa': 'HN',
  'America/Managua': 'NI',
  'America/Montevideo': 'UY',
  'America/Asuncion': 'PY',
  'America/La_Paz': 'BO',
  'America/Havana': 'CU',
  'America/Sao_Paulo': 'BR',
  'America/Rio_Branco': 'BR',
  'America/Manaus': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'America/Belem': 'BR',
  // Europa & otros
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'Europe/Lisbon': 'PT',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Rome': 'IT',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Zurich': 'CH',
  'Europe/Vienna': 'AT',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Warsaw': 'PL',
  'Asia/Dubai': 'AE',
  'Asia/Jerusalem': 'IL',
  'Asia/Tokyo': 'JP',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Pacific/Auckland': 'NZ',
};

export function detectIso2FromTimezone(tz?: string | null): string | null {
  const clean = String(tz || '').trim();
  if (!clean) return null;
  if (TIMEZONE_TO_ISO2[clean]) return TIMEZONE_TO_ISO2[clean];
  if (clean.startsWith('America/Argentina/')) return 'AR';
  if (clean.startsWith('America/Indiana/') || clean.startsWith('America/Kentucky/')) return 'US';
  return null;
}

export function detectIso2FromLocale(locale?: string | null): string | null {
  const clean = String(locale || '').trim();
  const match = clean.match(/[-_]([A-Za-z]{2})\b/);
  if (!match) return null;
  const iso2 = match[1].toUpperCase();
  return findCountryByIso2(iso2)?.iso2 || null;
}

export function splitNormalizedPhone(
  rawPhone?: string | null,
  fallbackDialCode?: string | null
): { dialCode: string; localNumber: string } {
  const trimmed = String(rawPhone || '').trim();
  const safeFallback =
    fallbackDialCode && VALID_DIAL_CODES.has(fallbackDialCode) ? fallbackDialCode : '';

  if (!trimmed) {
    return { dialCode: safeFallback, localNumber: '' };
  }

  // Handle explicit international prefix (+XX or 00XX)
  const normalizedPrefix = trimmed.startsWith('00')
    ? '+' + trimmed.slice(2)
    : trimmed;

  if (normalizedPrefix.startsWith('+')) {
    const compact = '+' + normalizedPrefix.slice(1).replace(/\D/g, '');
    for (const code of SORTED_DIAL_CODES_DESC) {
      if (compact.startsWith(code)) {
        return {
          dialCode: code,
          localNumber: compact.slice(code.length),
        };
      }
    }
  }

  const digitsOnly = trimmed.replace(/\D/g, '');
  return { dialCode: safeFallback, localNumber: digitsOnly };
}

export function normalizePhoneNumber(
  dialCode: string,
  localRaw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const cleanDial = String(dialCode || '').trim();
  const localDigits = String(localRaw || '').replace(/\D/g, '');

  if (!localDigits) {
    return { ok: true, value: '' };
  }

  if (!VALID_DIAL_CODES.has(cleanDial)) {
    return {
      ok: false,
      error: 'Selecciona el código de área (lada) de tu teléfono.',
    };
  }

  if (localDigits.length < 6) {
    return {
      ok: false,
      error: 'Escribe un número telefónico válido (mínimo 6 dígitos).',
    };
  }

  const totalDigits = cleanDial.replace(/\D/g, '').length + localDigits.length;
  if (localDigits.length > 15 || totalDigits > 15) {
    return {
      ok: false,
      error: 'El número telefónico es demasiado largo (máximo 15 dígitos en total).',
    };
  }

  return { ok: true, value: `${cleanDial} ${localDigits}` };
}
