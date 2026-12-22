export type AvatarCategory = 'femenino' | 'masculino' | 'emblema';

export interface AvatarOption {
  id: string;
  name: string;
  cat: AvatarCategory;
  trait: string;
  svg: string;
}

/**
 * 20 vivid, friendly, Apple-polished illustrated avatars for Geny Lab.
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
      <rect width="64" height="64" rx="18" fill="#0D9488"/>
      <circle cx="52" cy="12" r="22" fill="#2DD4BF" fill-opacity="0.38"/>
      <circle cx="10" cy="58" r="24" fill="#0F766E" fill-opacity="0.5"/>
      <path d="M18 30c0-10 6-17 14-17s14 7 14 17v12c-3 2-5.5 3-8 3H26c-2.5 0-5-1-8-3V30Z" fill="#4A2C2A"/>
      <path d="M13 64c1.8-12.5 9-19 19-19s17.2 6.5 19 19H13Z" fill="#F8FAFC"/>
      <path d="M25 45l7 15 7-15" fill="#10B981"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#F1C29B"/>
      <circle cx="32" cy="27" r="10.5" fill="#F6CCA8"/>
      <path d="M21 25c2.8-6 7.8-9.5 12-9.5 4.8 0 9 3 11 8.5-2.8-2.2-6-3-9.5-2.5-4.5.6-9.5 1.5-13.5 3.5Z" fill="#5D3A34"/>
      <circle cx="28" cy="27" r="1.4" fill="#1E293B"/>
      <circle cx="36" cy="27" r="1.4" fill="#1E293B"/>
      <circle cx="25.2" cy="29.8" r="1.8" fill="#FB7185" fill-opacity="0.35"/>
      <circle cx="38.8" cy="29.8" r="1.8" fill="#FB7185" fill-opacity="0.35"/>
      <path d="M29 31.8c1.6 1.5 4.4 1.5 6 0" stroke="#9A3412" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="21.5" cy="30" r="1.6" fill="#FDE68A"/>
      <circle cx="42.5" cy="30" r="1.6" fill="#FDE68A"/>
    </svg>`,
  },
  {
    id: 'directora',
    name: 'Directora',
    cat: 'femenino',
    trait: 'Decisión ejecutiva y temple firme',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#2563EB"/>
      <circle cx="50" cy="14" r="24" fill="#38BDF8" fill-opacity="0.36"/>
      <circle cx="12" cy="58" r="22" fill="#1D4ED8" fill-opacity="0.6"/>
      <path d="M18 28c0-9.5 6-15 14-15s14 5.5 14 15v10c-2 2.5-5 3.5-8 3.5H26c-3 0-6-1-8-3.5V28Z" fill="#1E1B24"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#F43F5E"/>
      <path d="M24 45l8 16 8-16" fill="#FFFFFF"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#E8B48A"/>
      <circle cx="32" cy="27" r="10.2" fill="#F1C39E"/>
      <path d="M20.5 26c1.5-8.5 7-12 13-12 5.2 0 9.5 3.5 10.5 11-3.5-3.5-7.5-5-12.5-4-4 .8-7.8 2.6-11 5Z" fill="#27222F"/>
      <path d="M26 24h4M34 24h4" stroke="#27222F" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#0F172A"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#0F172A"/>
      <path d="M29 31.8c1.7 1.4 4.3 1.4 6 0" stroke="#BE123C" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="21.8" cy="30" r="1.8" fill="#F8FAFC"/>
      <circle cx="42.2" cy="30" r="1.8" fill="#F8FAFC"/>
    </svg>`,
  },
  {
    id: 'visionaria',
    name: 'Visionaria',
    cat: 'femenino',
    trait: 'Lectura adelantada de tendencias',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#7C3AED"/>
      <circle cx="52" cy="14" r="24" fill="#C084FC" fill-opacity="0.38"/>
      <circle cx="10" cy="56" r="22" fill="#5B21B6" fill-opacity="0.55"/>
      <circle cx="32" cy="13" r="6.5" fill="#231610"/>
      <circle cx="22" cy="24" r="7" fill="#2E1C14"/>
      <circle cx="42" cy="24" r="7" fill="#2E1C14"/>
      <path d="M13 64c2-12 9-19 19-19s17 7 19 19H13Z" fill="#06B6D4"/>
      <path d="M25 45c2 3.5 12 3.5 14 0v6c-3 2.5-11 2.5-14 0v-6Z" fill="#0891B2"/>
      <rect x="28" y="36" width="8" height="10" rx="3" fill="#B87A56"/>
      <circle cx="32" cy="27" r="10.2" fill="#C68661"/>
      <path d="M22.5 23.5c2.2-5 6.8-7.8 9.5-7.8s7.3 2.8 9.5 7.8c-2.5-1.2-6-2-9.5-2s-7 .8-9.5 2Z" fill="#2E1C14"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#1C1917"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#1C1917"/>
      <circle cx="25" cy="30" r="1.8" fill="#F43F5E" fill-opacity="0.35"/>
      <circle cx="39" cy="30" r="1.8" fill="#F43F5E" fill-opacity="0.35"/>
      <path d="M28.8 31.8c1.8 1.6 4.6 1.6 6.4 0" stroke="#7C2D12" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="21" cy="31" r="2.6" stroke="#FBBF24" stroke-width="1.4"/>
      <circle cx="43" cy="31" r="2.6" stroke="#FBBF24" stroke-width="1.4"/>
    </svg>`,
  },
  {
    id: 'analista',
    name: 'Analista',
    cat: 'femenino',
    trait: 'Datos limpios antes que emociones',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0284C7"/>
      <circle cx="14" cy="12" r="24" fill="#38BDF8" fill-opacity="0.4"/>
      <circle cx="52" cy="56" r="22" fill="#0369A1" fill-opacity="0.5"/>
      <circle cx="32" cy="12.5" r="5.5" fill="#1E293B"/>
      <path d="M13 64c2-12.5 9-19 19-19s17 6.5 19 19H13Z" fill="#4338CA"/>
      <path d="M26 45l6 13 6-13" fill="#E0F2FE"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#EFC3A0"/>
      <circle cx="32" cy="27" r="10.2" fill="#F8D2B4"/>
      <path d="M21.5 26c1.2-7.5 5.5-12 10.5-12s9.3 4.5 10.5 12c-3-3.2-6.5-4.8-10.5-4.8S24.5 22.8 21.5 26Z" fill="#334155"/>
      <rect x="23.5" y="24.2" width="7.2" height="5" rx="2.2" fill="#FFFFFF" fill-opacity="0.28" stroke="#F59E0B" stroke-width="1.6"/>
      <rect x="33.3" y="24.2" width="7.2" height="5" rx="2.2" fill="#FFFFFF" fill-opacity="0.28" stroke="#F59E0B" stroke-width="1.6"/>
      <path d="M30.7 26.6h2.6" stroke="#F59E0B" stroke-width="1.6"/>
      <circle cx="27.1" cy="26.7" r="1.2" fill="#0F172A"/>
      <circle cx="36.9" cy="26.7" r="1.2" fill="#0F172A"/>
      <path d="M29 32.2c1.6 1.3 4.4 1.3 6 0" stroke="#9A3412" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'valkiria',
    name: 'Valkiria',
    cat: 'femenino',
    trait: 'Determinación y riesgo calculado',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#DB2777"/>
      <circle cx="52" cy="14" r="24" fill="#F472B6" fill-opacity="0.38"/>
      <circle cx="12" cy="58" r="22" fill="#9D174D" fill-opacity="0.55"/>
      <path d="M17 29c0-10.5 6.5-16.5 15-16.5s15 6 15 16.5l-1 14H18l-1-14Z" fill="#9A3412"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#0F172A"/>
      <path d="M23 45l9 14 9-14" fill="#A3E635"/>
      <path d="M27 45l5 12 5-12" fill="#1E293B"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#EDBE9A"/>
      <circle cx="32" cy="27" r="10.2" fill="#F5C9A8"/>
      <path d="M20.5 27c2-9 7.8-13 13.5-13 5 0 9.2 3.2 10.5 9.5-4.5-2.5-9-2.8-13.5-1.5-4 1.2-7.5 3-10.5 5Z" fill="#C2410C"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#1E293B"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#1E293B"/>
      <path d="M29 31.8c1.6 1.5 4.4 1.5 6 0" stroke="#9F1239" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="21.5" cy="30.2" r="1.7" fill="#A3E635"/>
      <circle cx="42.5" cy="30.2" r="1.7" fill="#A3E635"/>
    </svg>`,
  },
  {
    id: 'aurora',
    name: 'Aurora',
    cat: 'femenino',
    trait: 'Enfoque sereno en cada apertura',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#F59E0B"/>
      <circle cx="14" cy="14" r="24" fill="#FDE68A" fill-opacity="0.48"/>
      <circle cx="52" cy="54" r="24" fill="#EA580C" fill-opacity="0.42"/>
      <path d="M17 30c0-10.5 6.5-17 15-17s15 6.5 15 17c0 6-1.5 10-3 13H20c-1.5-3-3-7-3-13Z" fill="#D97706"/>
      <path d="M13 64c2-12 9-19 19-19s17 7 19 19H13Z" fill="#059669"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#F0C29A"/>
      <path d="M27 45c2.2 3.2 7.8 3.2 10 0" stroke="#FDE68A" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="32" cy="49.5" r="2" fill="#FDE68A"/>
      <circle cx="32" cy="27" r="10.2" fill="#F7D0AE"/>
      <path d="M20.5 26.5c2-8 6.8-12.5 11.5-12.5 5.2 0 9.5 4.2 11.5 12-3.5-3.2-7.2-4.6-11.5-4.6s-8 1.6-11.5 5.1Z" fill="#F59E0B"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#1E293B"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#1E293B"/>
      <circle cx="25" cy="29.8" r="1.9" fill="#FB7185" fill-opacity="0.38"/>
      <circle cx="39" cy="29.8" r="1.9" fill="#FB7185" fill-opacity="0.38"/>
      <path d="M28.8 31.8c1.8 1.6 4.6 1.6 6.4 0" stroke="#9A3412" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'nova',
    name: 'Nova',
    cat: 'femenino',
    trait: 'Energía moderna y proceso sólido',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#4F46E5"/>
      <circle cx="52" cy="12" r="24" fill="#22D3EE" fill-opacity="0.36"/>
      <circle cx="10" cy="56" r="24" fill="#EC4899" fill-opacity="0.28"/>
      <path d="M20 26c0-7.5 5-13 12-13s12 5.5 12 13v9c-2 2.5-5 4-8 4h-8c-3 0-6-1.5-8-4v-9Z" fill="#18121E"/>
      <path d="M13 64c2-12 9-19 19-19s17 7 19 19H13Z" fill="#0F172A"/>
      <path d="M24 45c2 5 14 5 16 0" stroke="#8CFF2E" stroke-width="3" stroke-linecap="round"/>
      <rect x="28" y="36" width="8" height="10" rx="3" fill="#8C5230"/>
      <circle cx="32" cy="27" r="10.2" fill="#9A5C38"/>
      <path d="M21.5 23.5c2.2-6 6.2-9 10.5-9s8.3 3 10.5 9c-3-1.8-6.5-2.6-10.5-2.6s-7.5.8-10.5 2.6Z" fill="#18121E"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#09090B"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#09090B"/>
      <path d="M28.8 31.8c1.8 1.5 4.6 1.5 6.4 0" stroke="#431407" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="21.5" cy="30" r="1.8" fill="#22D3EE"/>
      <circle cx="42.5" cy="30" r="1.8" fill="#22D3EE"/>
    </svg>`,
  },

  // ---- 7 Masculinos ----
  {
    id: 'estratega',
    name: 'Estratega',
    cat: 'masculino',
    trait: 'Metódico, sereno y fiel al plan',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0EA5E9"/>
      <circle cx="52" cy="14" r="24" fill="#34D399" fill-opacity="0.34"/>
      <circle cx="12" cy="58" r="24" fill="#1E3A8A" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#0F172A"/>
      <path d="M25 45l7 15 7-15" fill="#F8FAFC"/>
      <path d="M30 48l2 12 2-12-2-2-2 2Z" fill="#10B981"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#E6B892"/>
      <circle cx="32" cy="27" r="10.2" fill="#F2C8A5"/>
      <path d="M21 25.5c1-8.5 6-12.5 12-12.5 5.5 0 9.5 3.5 10 10.5-3.2-2.6-6.8-3.8-11-3.4-4 .4-7.5 2-11 5.4Z" fill="#1E293B"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#0F172A"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#0F172A"/>
      <path d="M29 31.8c1.6 1.3 4.4 1.3 6 0" stroke="#9A3412" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'arquitecto',
    name: 'Arquitecto',
    cat: 'masculino',
    trait: 'Estructura precisa en cada trade',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#6366F1"/>
      <circle cx="12" cy="14" r="24" fill="#A855F7" fill-opacity="0.34"/>
      <circle cx="52" cy="56" r="22" fill="#312E81" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#14B8A6"/>
      <path d="M25 45c2 4 12 4 14 0" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#DDB08B"/>
      <circle cx="32" cy="26.8" r="10.2" fill="#EAC19E"/>
      <path d="M22.5 29c1 5.5 4.5 8.5 9.5 8.5s8.5-3 9.5-8.5c-2.5 3-6 4.2-9.5 4.2S25 32 22.5 29Z" fill="#334155"/>
      <path d="M21.5 23.5c1.5-7 6-10.5 10.5-10.5s9 3.5 10.5 10.5c-3.5-2.5-7-3.5-10.5-3.5s-7 1-10.5 3.5Z" fill="#334155"/>
      <rect x="23.5" y="23.8" width="7.2" height="5" rx="1.5" stroke="#0F172A" stroke-width="1.6"/>
      <rect x="33.3" y="23.8" width="7.2" height="5" rx="1.5" stroke="#0F172A" stroke-width="1.6"/>
      <path d="M30.7 26.2h2.6" stroke="#0F172A" stroke-width="1.6"/>
      <circle cx="27.1" cy="26.3" r="1.1" fill="#0F172A"/>
      <circle cx="36.9" cy="26.3" r="1.1" fill="#0F172A"/>
      <path d="M29.4 31.8c1.4.9 3.8.9 5.2 0" stroke="#7C2D12" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'capitan',
    name: 'Capitán',
    cat: 'masculino',
    trait: 'Liderazgo y control bajo presión',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0891B2"/>
      <circle cx="52" cy="14" r="24" fill="#22D3EE" fill-opacity="0.34"/>
      <circle cx="10" cy="56" r="24" fill="#164E63" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#1E293B"/>
      <path d="M26 45l6 12 6-12" fill="#FBBF24"/>
      <path d="M28 45l4 10 4-10" fill="#0F172A"/>
      <rect x="28" y="36.5" width="8" height="9.5" rx="3" fill="#C99268"/>
      <circle cx="32" cy="27" r="10.2" fill="#D9A177"/>
      <path d="M21.5 23c1.5-6.5 5.5-9.5 10.5-9.5s9 3 10.5 9.5c-3.5-2.2-6.8-3.2-10.5-3.2s-7 1-10.5 3.2Z" fill="#1E293B"/>
      <path d="M27.5 32.5c1.5 2 3 3 4.5 3s3-1 4.5-3" fill="#1E293B"/>
      <circle cx="28" cy="26.8" r="1.4" fill="#0F172A"/>
      <circle cx="36" cy="26.8" r="1.4" fill="#0F172A"/>
      <path d="M29 31.2c1.6 1.2 4.4 1.2 6 0" stroke="#78350F" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'cuantico',
    name: 'Cuántico',
    cat: 'masculino',
    trait: 'Lógica probabilística y calma',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#4C1D95"/>
      <circle cx="50" cy="12" r="24" fill="#38BDF8" fill-opacity="0.34"/>
      <circle cx="10" cy="56" r="22" fill="#7C3AED" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#1E1B4B"/>
      <path d="M26 46v10M38 46v10" stroke="#22D3EE" stroke-width="2" stroke-linecap="round"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#DDA97E"/>
      <circle cx="32" cy="27" r="10.2" fill="#E8BA92"/>
      <path d="M20.5 25c1-7 5-11.5 11.5-11.5 5 0 9.5 3.2 11 9.5-2.5-.8-4.5-3-7.5-3.2-3.5-.3-8.5 1.8-15 5.2Z" fill="#312E81"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#0F172A"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#0F172A"/>
      <path d="M29 31.8c1.6 1.3 4.4 1.3 6 0" stroke="#7C2D12" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'maestro',
    name: 'Maestro',
    cat: 'masculino',
    trait: 'Experiencia y disciplina diaria',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#D97706"/>
      <circle cx="52" cy="14" r="24" fill="#FDE047" fill-opacity="0.32"/>
      <circle cx="10" cy="58" r="22" fill="#92400E" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#881337"/>
      <path d="M25 45l7 15 7-15" fill="#F8FAFC"/>
      <rect x="28" y="36.5" width="8" height="9.5" rx="3" fill="#8D5524"/>
      <circle cx="32" cy="27" r="10.2" fill="#9C6030"/>
      <path d="M21.5 23.5c1.5-6.8 6-10 10.5-10s9 3.2 10.5 10c-3.5-2.6-7-3.6-10.5-3.6s-7 1-10.5 3.6Z" fill="#E2E8F0"/>
      <path d="M22.5 29c1 5.5 4.5 8.5 9.5 8.5s8.5-3 9.5-8.5c-2.5 3-6 4-9.5 4s-7-1-9.5-4Z" fill="#E2E8F0"/>
      <circle cx="28" cy="26.5" r="1.4" fill="#1C1917"/>
      <circle cx="36" cy="26.5" r="1.4" fill="#1C1917"/>
      <path d="M29 31.2c1.6 1.2 4.4 1.2 6 0" stroke="#451A03" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'pionero',
    name: 'Pionero',
    cat: 'masculino',
    trait: 'Visión de largo plazo y constancia',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#10B981"/>
      <circle cx="52" cy="14" r="24" fill="#A3E635" fill-opacity="0.34"/>
      <circle cx="12" cy="56" r="22" fill="#047857" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#2563EB"/>
      <path d="M26 45c2 3.8 10 3.8 12 0" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
      <rect x="28" y="37" width="8" height="9" rx="3" fill="#EDBE9A"/>
      <circle cx="32" cy="27" r="10.2" fill="#F6CEAF"/>
      <path d="M21 24c1.5-7 6.5-11 11.5-11 4.8 0 9.5 3.5 10.5 10.5-3.2-2.2-6.8-3.2-11-2.8-3.8.3-7.5 1.4-11 3.3Z" fill="#78350F"/>
      <circle cx="28" cy="27.2" r="1.4" fill="#1E293B"/>
      <circle cx="36" cy="27.2" r="1.4" fill="#1E293B"/>
      <path d="M28.8 31.8c1.8 1.6 4.6 1.6 6.4 0" stroke="#9A3412" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'guardian',
    name: 'Guardián',
    cat: 'masculino',
    trait: 'Protección del capital primero',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#E11D48"/>
      <circle cx="14" cy="14" r="24" fill="#FB923C" fill-opacity="0.34"/>
      <circle cx="52" cy="56" r="22" fill="#9F1239" fill-opacity="0.5"/>
      <path d="M12 64c2-12 9.5-19 20-19s18 7 20 19H12Z" fill="#1E293B"/>
      <path d="M24 45l8 12 8-12" fill="#8CFF2E"/>
      <path d="M27 45l5 9 5-9" fill="#0F172A"/>
      <rect x="28" y="36.5" width="8" height="9.5" rx="3" fill="#7C4725"/>
      <circle cx="32" cy="27" r="10.2" fill="#8D552E"/>
      <path d="M22.5 22.5c1.5-5.5 5.5-8.5 9.5-8.5s8 3 9.5 8.5c-3-1.8-6.2-2.6-9.5-2.6s-6.5.8-9.5 2.6Z" fill="#111827"/>
      <path d="M22.8 29.2c1 5.2 4.5 8 9.2 8s8.2-2.8 9.2-8c-2.5 2.8-5.8 3.8-9.2 3.8s-6.7-1-9.2-3.8Z" fill="#111827"/>
      <circle cx="28" cy="26.5" r="1.4" fill="#09090B"/>
      <circle cx="36" cy="26.5" r="1.4" fill="#09090B"/>
      <path d="M29 31.2c1.6 1.2 4.4 1.2 6 0" stroke="#F5D0FE" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`,
  },

  // ---- 6 Emblemas ----
  {
    id: 'halcon',
    name: 'Halcón',
    cat: 'emblema',
    trait: 'Precisión y paciencia para esperar',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0284C7"/>
      <circle cx="52" cy="12" r="24" fill="#38BDF8" fill-opacity="0.45"/>
      <circle cx="10" cy="56" r="22" fill="#1E3A8A" fill-opacity="0.5"/>
      <polygon points="32,10 52,22 47,44 32,55 17,44 12,22" fill="#0F172A" stroke="#7DD3FC" stroke-width="1.6"/>
      <polygon points="32,16 46,25 32,33 18,25" fill="#F8FAFC"/>
      <polygon points="18,25 32,33 27,43 19,37" fill="#94A3B8"/>
      <polygon points="46,25 32,33 37,43 45,37" fill="#CBD5E1"/>
      <polygon points="27,33 32,47 37,33 32,30" fill="#FBBF24"/>
      <circle cx="25.5" cy="27" r="2.2" fill="#0EA5E9"/>
      <circle cx="38.5" cy="27" r="2.2" fill="#0EA5E9"/>
    </svg>`,
  },
  {
    id: 'toro',
    name: 'Toro',
    cat: 'emblema',
    trait: 'Convicción firme con riesgo definido',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#059669"/>
      <circle cx="52" cy="14" r="24" fill="#34D399" fill-opacity="0.42"/>
      <circle cx="10" cy="58" r="24" fill="#064E3B" fill-opacity="0.55"/>
      <path d="M12 19c4 1 7.5 3.5 11 7l5-4.5c-5-6.5-10-10-16-11v8.5Z" fill="#FDE047"/>
      <path d="M52 19c-4 1-7.5 3.5-11 7l-5-4.5c5-6.5 10-10 16-11v8.5Z" fill="#FDE047"/>
      <polygon points="19,25 45,25 41,45 32,53 23,45" fill="#1E293B" stroke="#FBBF24" stroke-width="1.6" stroke-linejoin="round"/>
      <polygon points="24,25 40,25 38,39 32,45 26,39" fill="#334155"/>
      <circle cx="26.5" cy="32.5" r="2" fill="#8CFF2E"/>
      <circle cx="37.5" cy="32.5" r="2" fill="#8CFF2E"/>
      <rect x="25" y="42" width="14" height="7" rx="3.5" fill="#F59E0B"/>
      <circle cx="29" cy="45.5" r="1.4" fill="#78350F"/>
      <circle cx="35" cy="45.5" r="1.4" fill="#78350F"/>
    </svg>`,
  },
  {
    id: 'zen',
    name: 'Zen',
    cat: 'emblema',
    trait: 'Calma absoluta ante la volatilidad',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#7C3AED"/>
      <circle cx="52" cy="14" r="24" fill="#F472B6" fill-opacity="0.4"/>
      <circle cx="10" cy="56" r="24" fill="#4C1D95" fill-opacity="0.5"/>
      <circle cx="32" cy="32" r="20" stroke="#FDE68A" stroke-opacity="0.45" stroke-width="1.5"/>
      <path d="M32 14c7 8 7 18 0 28-7-10-7-20 0-28Z" fill="#FDE68A"/>
      <path d="M32 42c-10-3-16-10-18-19 9 2 15 9 18 19Z" fill="#F472B6"/>
      <path d="M32 42c10-3 16-10 18-19-9 2-15 9-18 19Z" fill="#FB7185"/>
      <path d="M16 44c6-3 26-3 32 0-4 6-10 8-16 8s-12-2-16-8Z" fill="#2DD4BF"/>
      <circle cx="32" cy="32" r="4" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    id: 'geny',
    name: 'Geny',
    cat: 'emblema',
    trait: 'Mentalidad cuantitativa y de datos',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0F172A"/>
      <circle cx="14" cy="12" r="24" fill="#06B6D4" fill-opacity="0.48"/>
      <circle cx="52" cy="52" r="24" fill="#84CC16" fill-opacity="0.42"/>
      <circle cx="32" cy="32" r="22" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.4"/>
      <polygon points="32,12 51,46 39,46 32,32 25,46 13,46" fill="#8CFF2E"/>
      <polygon points="32,12 51,46 39,46 32,32" fill="#22D3EE" fill-opacity="0.55"/>
      <polygon points="32,32 40,46 24,46" fill="#10B981"/>
      <circle cx="32" cy="12" r="3" fill="#FFFFFF"/>
    </svg>`,
  },
  {
    id: 'lobo',
    name: 'Lobo',
    cat: 'emblema',
    trait: 'Instinto frío y disciplina táctica',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#312E81"/>
      <circle cx="50" cy="12" r="24" fill="#60A5FA" fill-opacity="0.38"/>
      <circle cx="12" cy="56" r="24" fill="#1E1B4B" fill-opacity="0.6"/>
      <polygon points="16,13 26,24 38,24 48,13 50,35 32,54 14,35" fill="#E2E8F0"/>
      <polygon points="16,13 26,24 20,30" fill="#94A3B8"/>
      <polygon points="48,13 38,24 44,30" fill="#CBD5E1"/>
      <polygon points="32,24 44,32 32,54 20,32" fill="#F8FAFC"/>
      <path d="M22 31l6 2.5M42 31l-6 2.5" stroke="#0EA5E9" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="25" cy="31.5" r="1.7" fill="#FBBF24"/>
      <circle cx="39" cy="31.5" r="1.7" fill="#FBBF24"/>
      <polygon points="28.5,41 35.5,41 32,46" fill="#0F172A"/>
    </svg>`,
  },
  {
    id: 'fenix',
    name: 'Fénix',
    cat: 'emblema',
    trait: 'Resiliencia tras cada operación',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#EA580C"/>
      <circle cx="14" cy="14" r="24" fill="#FACC15" fill-opacity="0.4"/>
      <circle cx="52" cy="56" r="24" fill="#BE123C" fill-opacity="0.52"/>
      <path d="M10 23c9 1 16 6 22 15 6-9 13-14 22-15-4 11-11 19-22 25-11-6-18-14-22-25Z" fill="#FDE047"/>
      <path d="M15 27c6 1 12 5 17 11 5-6 11-10 17-11-3 8-9 14-17 18-8-4-14-10-17-18Z" fill="#FB7185"/>
      <path d="M32 10l6 14-6 18-6-18 6-14Z" fill="#FFFFFF"/>
      <circle cx="32" cy="23" r="2.6" fill="#EA580C"/>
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
