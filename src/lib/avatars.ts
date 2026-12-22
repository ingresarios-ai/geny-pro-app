export type AvatarCategory = 'femenino' | 'masculino' | 'emblema';

export interface AvatarOption {
  id: string;
  name: string;
  cat: AvatarCategory;
  trait: string;
  svg: string;
}

/**
 * 20 refined, friendly, non-childish geometric avatars for Geny Lab.
 * Flat/opacity-layered SVGs (no <defs> or url(#id) references) so multiple
 * avatars can safely coexist anywhere in the DOM without ID collisions.
 */
export const AVATARS: AvatarOption[] = [
  // ---- 7 Femeninos ----
  {
    id: 'mentora',
    name: 'Mentora',
    cat: 'femenino',
    trait: 'Claridad, paciencia y visión larga',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A1311"/>
      <circle cx="32" cy="29" r="19" stroke="#34D399" stroke-opacity="0.26" stroke-width="1.5" stroke-dasharray="4 3"/>
      <path d="M15 55c2-10 8.5-15 17-15s15 5 17 15" fill="#122620" stroke="#34D399" stroke-opacity="0.55" stroke-width="1.4"/>
      <path d="M27 40l5 12 5-12" fill="#0A1311"/>
      <path d="M21 28c0-9 4.5-15 11-15s11 6 11 15v8c-2.5 2-4.8 3-7 3h-8c-2.2 0-4.5-1-7-3v-8Z" fill="#0F201B"/>
      <path d="M23.5 26.5c0-5.8 3.8-10 8.5-10s8.5 4.2 8.5 10c0 5-3.6 9-8.5 9s-8.5-4-8.5-9Z" fill="#1E3830" stroke="#8CFF2E" stroke-opacity="0.72" stroke-width="1.4"/>
      <path d="M22.5 21.5c3-3.6 6.8-5.4 10-5.4 3.4 0 6.8 1.5 9 4.8" stroke="#34D399" stroke-width="2" stroke-linecap="round"/>
      <path d="M28 27c1.6 1.2 6.4 1.2 8 0" stroke="#8CFF2E" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'directora',
    name: 'Directora',
    cat: 'femenino',
    trait: 'Decisión ejecutiva y temple firme',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B1110"/>
      <circle cx="32" cy="32" r="24" stroke="#8CFF2E" stroke-opacity="0.2" stroke-width="1.5"/>
      <path d="M14 55c2.2-10 8.8-15 18-15s15.8 5 18 15" fill="#17231E" stroke="#8CFF2E" stroke-opacity="0.45" stroke-width="1.4"/>
      <path d="M25 40l7 10 7-10" fill="#0B1110" stroke="#8CFF2E" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M20 27c0-9 5-14 12-14s12 5 12 14c0 6-2 10-4 12h-16c-2-2-4-6-4-12Z" fill="#0F1815"/>
      <path d="M23.5 25.5c0-5.2 3.8-9 8.5-9s8.5 3.8 8.5 9c0 5.1-3.8 9.2-8.5 9.2s-8.5-4.1-8.5-9.2Z" fill="#21312A" stroke="#8CFF2E" stroke-opacity="0.65" stroke-width="1.4"/>
      <path d="M21 22c3-5 11-7 19-2" stroke="#8CFF2E" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round"/>
      <path d="M26 26h12" stroke="#8CFF2E" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'visionaria',
    name: 'Visionaria',
    cat: 'femenino',
    trait: 'Lectura adelantada de tendencias',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A1214"/>
      <circle cx="32" cy="24" r="16" stroke="#2DD4BF" stroke-opacity="0.24" stroke-width="1.5"/>
      <path d="M16 55c2-10 8-14.5 16-14.5S46 45 48 55" fill="#112428" stroke="#2DD4BF" stroke-opacity="0.55" stroke-width="1.4"/>
      <circle cx="32" cy="14" r="5" fill="#0D2024" stroke="#8CFF2E" stroke-opacity="0.65" stroke-width="1.4"/>
      <path d="M22.5 27c0-6.5 4.2-11 9.5-11s9.5 4.5 9.5 11v8H22.5v-8Z" fill="#0F1F24"/>
      <path d="M24 26.5c0-4.8 3.6-8.8 8-8.8s8 4 8 8.8c0 4.8-3.6 8.6-8 8.6s-8-3.8-8-8.6Z" fill="#1A353B" stroke="#2DD4BF" stroke-width="1.4"/>
      <path d="M27.5 26.5h9" stroke="#8CFF2E" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M27 41l5 6 5-6" stroke="#8CFF2E" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'analista',
    name: 'Analista',
    cat: 'femenino',
    trait: 'Datos limpios antes que emociones',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0C130E"/>
      <path d="M15 55c2-10 8-15 17-15s15 5 17 15" fill="#152418" stroke="#8CFF2E" stroke-opacity="0.45" stroke-width="1.4"/>
      <path d="M21 25c0-7.5 4.8-13 11-13s11 5.5 11 13c0 7-1.5 12-3 14H24c-1.5-2-3-7-3-14Z" fill="#101C12"/>
      <circle cx="32" cy="26" r="8.8" fill="#1F3423" stroke="#34D399" stroke-width="1.4"/>
      <rect x="24.5" y="23.5" width="6.5" height="4.5" rx="1.6" stroke="#8CFF2E" stroke-width="1.6"/>
      <rect x="33" y="23.5" width="6.5" height="4.5" rx="1.6" stroke="#8CFF2E" stroke-width="1.6"/>
      <path d="M31 25.5h2" stroke="#8CFF2E" stroke-width="1.6"/>
      <path d="M26 42h12" stroke="#34D399" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'valkiria',
    name: 'Valkiria',
    cat: 'femenino',
    trait: 'Determinación y riesgo calculado',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B1113"/>
      <polygon points="32,8 52,20 48,46 32,56 16,46 12,20" fill="#111C20" stroke="#8CFF2E" stroke-opacity="0.24" stroke-width="1.4"/>
      <path d="M16 54c2-9 8-13.5 16-13.5s14 4.5 16 13.5" fill="#16282B" stroke="#34D399" stroke-opacity="0.55" stroke-width="1.3"/>
      <path d="M20 27c1-8 5.5-13 12-13s11 5 12 13l-2 10H22l-2-10Z" fill="#0E1A1E"/>
      <path d="M23.5 26c0-5 3.8-8.8 8.5-8.8s8.5 3.8 8.5 8.8c0 5-3.6 9-8.5 9s-8.5-4-8.5-9Z" fill="#1C343A" stroke="#8CFF2E" stroke-width="1.5"/>
      <path d="M24 22l8-4 8 4" stroke="#8CFF2E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M28.5 28h7" stroke="#D9FFAE" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'aurora',
    name: 'Aurora',
    cat: 'femenino',
    trait: 'Enfoque sereno en cada apertura',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#091412"/>
      <path d="M12 34c8-16 32-16 40 0" stroke="#34D399" stroke-opacity="0.32" stroke-width="2" stroke-linecap="round"/>
      <path d="M16 38c6.5-12 25.5-12 32 0" stroke="#8CFF2E" stroke-opacity="0.28" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M15 55c2.2-10 8.5-15 17-15s14.8 5 17 15" fill="#122822" stroke="#8CFF2E" stroke-opacity="0.45" stroke-width="1.4"/>
      <path d="M21.5 29c0-7.5 4.8-13 10.5-13s10.5 5.5 10.5 13c0 4-1.2 7.5-3 9.5H24.5c-1.8-2-3-5.5-3-9.5Z" fill="#0E201B"/>
      <circle cx="32" cy="27" r="8.5" fill="#1D3A31" stroke="#8CFF2E" stroke-opacity="0.72" stroke-width="1.4"/>
      <path d="M28.5 27.5c1.5 1.4 5.5 1.4 7 0" stroke="#8CFF2E" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="32" cy="14" r="2.2" fill="#8CFF2E"/>
    </svg>`,
  },
  {
    id: 'nova',
    name: 'Nova',
    cat: 'femenino',
    trait: 'Energía moderna y proceso sólido',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B1014"/>
      <circle cx="32" cy="32" r="23" stroke="#8CFF2E" stroke-opacity="0.22" stroke-width="1.4" stroke-dasharray="2 4"/>
      <path d="M15 55c2-10 8.2-15 17-15s15 5 17 15" fill="#14212B" stroke="#38BDF8" stroke-opacity="0.45" stroke-width="1.4"/>
      <path d="M22 28c0-8 4.4-14 10-14 3.5 0 6.5 1.8 8.3 4.8C42.5 22.5 43 27 42 33c-.5 2.5-1.5 4.5-2.5 6h-15c-1.5-2-2.5-6-2.5-11Z" fill="#0F1922"/>
      <path d="M24 26.5c0-5 3.6-8.8 8-8.8s8 3.8 8 8.8-3.6 8.8-8 8.8-8-3.8-8-8.8Z" fill="#1C2E3C" stroke="#8CFF2E" stroke-opacity="0.78" stroke-width="1.4"/>
      <path d="M26 25.5h12" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/>
      <path d="M32 41l4 6-4 5-4-5 4-6Z" fill="#8CFF2E" fill-opacity="0.85"/>
    </svg>`,
  },

  // ---- 7 Masculinos ----
  {
    id: 'estratega',
    name: 'Estratega',
    cat: 'masculino',
    trait: 'Metódico, sereno y fiel al plan',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B120C"/>
      <circle cx="32" cy="32" r="24" stroke="#8CFF2E" stroke-opacity="0.24" stroke-width="1.5"/>
      <path d="M16 54c1.8-9.5 8.4-14 16-14s14.2 4.5 16 14" fill="#172419" stroke="#4D7A36" stroke-width="1.4"/>
      <path d="M24 41l8 8 8-8" fill="#0D160E" stroke="#8CFF2E" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="32" cy="24" r="9.5" fill="#1B2A1E" stroke="#8CFF2E" stroke-opacity="0.7" stroke-width="1.5"/>
      <path d="M24.5 23.5h15" stroke="#8CFF2E" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="32" cy="12" r="2" fill="#8CFF2E"/>
    </svg>`,
  },
  {
    id: 'arquitecto',
    name: 'Arquitecto',
    cat: 'masculino',
    trait: 'Estructura precisa en cada trade',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A1012"/>
      <rect x="10" y="10" width="44" height="44" rx="10" stroke="#8CFF2E" stroke-opacity="0.2" stroke-width="1.4"/>
      <path d="M15 55c2-10 8-14.5 17-14.5S47 45 49 55" fill="#142126" stroke="#8CFF2E" stroke-opacity="0.4" stroke-width="1.4"/>
      <rect x="23" y="15" width="18" height="20" rx="7" fill="#1D2F36" stroke="#8CFF2E" stroke-opacity="0.75" stroke-width="1.4"/>
      <rect x="25" y="21.5" width="6" height="4.2" rx="1.2" stroke="#8CFF2E" stroke-width="1.5"/>
      <rect x="33" y="21.5" width="6" height="4.2" rx="1.2" stroke="#8CFF2E" stroke-width="1.5"/>
      <path d="M23 19c3-4 15-4 18 0" stroke="#34D399" stroke-width="2" stroke-linecap="round"/>
      <path d="M27 42l5 8 5-8" stroke="#34D399" stroke-width="1.6" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'capitan',
    name: 'Capitán',
    cat: 'masculino',
    trait: 'Liderazgo y control bajo presión',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0C110F"/>
      <path d="M14 55c2-10 8.5-15 18-15s16 5 18 15" fill="#15231C" stroke="#8CFF2E" stroke-opacity="0.5" stroke-width="1.4"/>
      <path d="M22 41h20M26 46h12" stroke="#8CFF2E" stroke-opacity="0.5" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M23 20c0-5 4-8 9-8s9 3 9 8v6c0 5-4 9-9 9s-9-4-9-9v-6Z" fill="#1C2E24" stroke="#8CFF2E" stroke-opacity="0.72" stroke-width="1.5"/>
      <path d="M21 20h22l-2-5H23l-2 5Z" fill="#0E1913" stroke="#8CFF2E" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M27 27h10" stroke="#D9FFAE" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'cuantico',
    name: 'Cuántico',
    cat: 'masculino',
    trait: 'Lógica probabilística y calma',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#091114"/>
      <circle cx="32" cy="26" r="18" stroke="#2DD4BF" stroke-opacity="0.22" stroke-width="1.4" stroke-dasharray="5 3"/>
      <path d="M16 55c2-10 8-14.5 16-14.5S46 45 48 55" fill="#11222A" stroke="#2DD4BF" stroke-opacity="0.5" stroke-width="1.4"/>
      <polygon points="32,14 41,19 41,30 32,35 23,30 23,19" fill="#17303A" stroke="#8CFF2E" stroke-width="1.5"/>
      <path d="M26 24.5h12" stroke="#8CFF2E" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="32" cy="46" r="2.6" fill="#2DD4BF"/>
      <path d="M32 39v4" stroke="#2DD4BF" stroke-width="1.6"/>
    </svg>`,
  },
  {
    id: 'maestro',
    name: 'Maestro',
    cat: 'masculino',
    trait: 'Experiencia y disciplina diaria',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0D110C"/>
      <circle cx="32" cy="32" r="23" stroke="#8CFF2E" stroke-opacity="0.18" stroke-width="1.5"/>
      <path d="M15 55c2.2-10 8.5-15 17-15s14.8 5 17 15" fill="#192418" stroke="#8CFF2E" stroke-opacity="0.45" stroke-width="1.4"/>
      <circle cx="32" cy="24" r="9.5" fill="#202E1E" stroke="#8CFF2E" stroke-opacity="0.65" stroke-width="1.4"/>
      <path d="M23 28c0 5 4 9 9 9s9-4 9-9l-2 1c-2.5 3.5-11.5 3.5-14 0l-2-1Z" fill="#0E150D"/>
      <path d="M27.5 23.5h9" stroke="#8CFF2E" stroke-width="2" stroke-linecap="round"/>
      <path d="M26 42l6 6 6-6" stroke="#8CFF2E" stroke-width="1.6" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'pionero',
    name: 'Pionero',
    cat: 'masculino',
    trait: 'Visión de largo plazo y constancia',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B1310"/>
      <path d="M12 46L26 32l8 8 18-20" stroke="#8CFF2E" stroke-opacity="0.24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 55c2-9.5 8-14 16-14s14 4.5 16 14" fill="#14261E" stroke="#34D399" stroke-opacity="0.5" stroke-width="1.4"/>
      <circle cx="32" cy="25" r="9.2" fill="#1A3327" stroke="#8CFF2E" stroke-width="1.5"/>
      <path d="M23.5 21c4-4 13-4 17 0" stroke="#8CFF2E" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M28 26.5h8" stroke="#D9FFAE" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'guardian',
    name: 'Guardián',
    cat: 'masculino',
    trait: 'Protección del capital primero',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A110E"/>
      <path d="M32 9l18 7v15c0 12-8 20-18 24-10-4-18-12-18-24V16l18-7Z" fill="#12211A" stroke="#8CFF2E" stroke-opacity="0.34" stroke-width="1.5"/>
      <path d="M22 48c1.6-6.2 5.4-9.5 10-9.5s8.4 3.3 10 9.5" fill="#1A3126" stroke="#34D399" stroke-opacity="0.5" stroke-width="1.3"/>
      <circle cx="32" cy="26" r="8" fill="#1C3428" stroke="#8CFF2E" stroke-width="1.5"/>
      <path d="M26.5 25.5h11" stroke="#8CFF2E" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
  },

  // ---- 6 Emblemas ----
  {
    id: 'halcon',
    name: 'Halcón',
    cat: 'emblema',
    trait: 'Precisión y paciencia para esperar',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0C1110"/>
      <polygon points="32,8 52,21 48,45 32,56 16,45 12,21" fill="#131D19" stroke="#8CFF2E" stroke-opacity="0.32" stroke-width="1.5"/>
      <path d="M17 24l15 7 15-7-4 12-11-4-11 4-4-12Z" fill="#1E2F26" stroke="#8CFF2E" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M26 36l6 10 6-10-6-2-6 2Z" fill="#8CFF2E" fill-opacity="0.88"/>
      <path d="M24 27l5 2M40 27l-5 2" stroke="#0C1110" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="17" r="2.2" fill="#34D399"/>
    </svg>`,
  },
  {
    id: 'toro',
    name: 'Toro',
    cat: 'emblema',
    trait: 'Convicción firme con riesgo definido',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0D110A"/>
      <circle cx="32" cy="34" r="22" stroke="#8CFF2E" stroke-opacity="0.2" stroke-width="1.5"/>
      <path d="M14 21c3.5 1 6.5 3.5 9.5 6.5l5-4c-4.5-6-9-9.5-14.5-10.5v8Z" fill="#8CFF2E"/>
      <path d="M50 21c-3.5 1-6.5 3.5-9.5 6.5l-5-4c4.5-6 9-9.5 14.5-10.5v8Z" fill="#8CFF2E"/>
      <path d="M20 27h24l-3 18-9 7-9-7-3-18Z" fill="#192616" stroke="#8CFF2E" stroke-opacity="0.72" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M27 36h10M29 44h6" stroke="#8CFF2E" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'zen',
    name: 'Zen',
    cat: 'emblema',
    trait: 'Calma absoluta ante la volatilidad',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A1110"/>
      <path d="M18 46a20 20 0 1 1 28 0" stroke="#8CFF2E" stroke-width="2.2" stroke-linecap="round" stroke-opacity="0.85"/>
      <circle cx="32" cy="32" r="12" fill="#13221D" stroke="#34D399" stroke-width="1.5"/>
      <circle cx="32" cy="32" r="4.5" fill="#8CFF2E"/>
      <path d="M20 50h24" stroke="#34D399" stroke-opacity="0.55" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'geny',
    name: 'Geny',
    cat: 'emblema',
    trait: 'Mentalidad cuantitativa y de datos',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A0F0A"/>
      <circle cx="32" cy="32" r="23" stroke="#8CFF2E" stroke-opacity="0.24" stroke-width="1.5"/>
      <circle cx="32" cy="32" r="17" stroke="#34D399" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="3 3"/>
      <path d="M32 13L50 45H40L32 30L24 45H14L32 13Z" fill="#8CFF2E"/>
      <path d="M32 30L40 45H24L32 30Z" fill="#2F6E08"/>
      <circle cx="32" cy="13" r="2.5" fill="#D9FFAE"/>
    </svg>`,
  },
  {
    id: 'lobo',
    name: 'Lobo',
    cat: 'emblema',
    trait: 'Instinto frío y disciplina táctica',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0B0F10"/>
      <polygon points="18,14 27,24 37,24 46,14 48,34 32,52 16,34" fill="#172226" stroke="#8CFF2E" stroke-opacity="0.65" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="32,36 39,43 32,51 25,43" fill="#0B0F10" stroke="#34D399" stroke-width="1.3"/>
      <path d="M23 31l5 2M41 31l-5 2" stroke="#8CFF2E" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="32" cy="40" r="2" fill="#8CFF2E"/>
    </svg>`,
  },
  {
    id: 'fenix',
    name: 'Fénix',
    cat: 'emblema',
    trait: 'Resiliencia tras cada operación',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0A120E"/>
      <circle cx="32" cy="32" r="23" stroke="#8CFF2E" stroke-opacity="0.2" stroke-width="1.5"/>
      <path d="M12 24c8 1 14 5 20 13 6-8 12-12 20-13-4 10-10 17-20 22-10-5-16-12-20-22Z" fill="#162B20" stroke="#8CFF2E" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M32 13l5 12-5 15-5-15 5-12Z" fill="#8CFF2E"/>
      <circle cx="32" cy="23" r="2.2" fill="#0A120E"/>
    </svg>`,
  },
];

export const VALID_AVATAR_IDS = new Set<string>(AVATARS.map((a) => a.id));

export function getAvatarById(id?: string | null): AvatarOption {
  return AVATARS.find((a) => a.id === id) || AVATARS[7]; // default: estratega
}

export function getAvatarSvg(id?: string | null): string {
  return getAvatarById(id).svg;
}

export function sanitizeAlias(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[<>&"'`]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}
