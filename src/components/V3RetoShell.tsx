'use client';

import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  CandlestickChart,
  Home,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  Menu,
  Moon,
  PlayCircle,
  Radar,
  Sparkles,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getAvatarSvg } from '@/lib/avatars';

interface V3RetoShellProps {
  userId: string;
  firstName: string;
  email: string;
  role: string;
  planLabel: string;
  planTier: 'core' | 'pro';
  allowedTools?: string[];
  rankingAlias?: string;
  avatarId?: string;
  initialUiMode?: 'classic' | 'guided' | 'v3';
  children: React.ReactNode;
}

const SIDEBAR_GROUPS = [
  {
    label: 'Mi ruta',
    items: [
      { key: 'inicio', href: '/#inicio', label: 'Inicio', icon: Home },
      { key: 'ruta', href: '/#ruta', label: 'Mapa de Ruta', icon: MapIcon },
      { key: 'reto21', href: '/reto21', label: 'Reto 1K - 10K', icon: CalendarDays },
      { key: 'progreso', href: '/#progreso', label: 'Mi Progreso', icon: BarChart3 },
    ],
  },
  {
    label: 'Trading',
    items: [
      { key: 'trading', href: '/#trading', label: 'Bitácora', icon: CandlestickChart },
      { key: 'radar', href: '/#radar', label: 'Radar de Mercado', icon: Radar },
      { key: 'opciones', href: '/#opciones', label: 'Simulador de Opciones', icon: LayoutGrid },
      { key: 'replay', href: '/#replay', label: 'Market Replay', icon: PlayCircle },
    ],
  },
  {
    label: 'Finanzas y apoyo',
    items: [
      { key: 'dinero', href: '/#dinero', label: 'Mi Dinero', icon: Wallet },
      { key: 'metas', href: '/#metas', label: 'Mis Metas', icon: Target },
      { key: 'mentalidad', href: '/#mentalidad', label: 'Mentalidad', icon: Sparkles },
      { key: 'geny', href: '/#geny', label: 'Mentora Geny IA', icon: Bot },
    ],
  },
];

export function V3RetoShell({
  userId,
  firstName,
  email,
  role,
  planLabel,
  planTier,
  allowedTools,
  rankingAlias,
  avatarId,
  initialUiMode,
  children,
}: V3RetoShellProps) {
  const isAdmin = role === 'admin';
  const isStaff = isAdmin || role === 'mentor';
  const adminPickKey = `genyAdminUiPick:${userId}`;
  const [isV3, setIsV3] = useState<boolean>(isAdmin ? true : isStaff && initialUiMode === 'v3');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let localMode: string | null = null;
    let adminPick: string | null = null;
    let storedTheme: 'light' | 'dark' = 'light';
    try {
      localMode = localStorage.getItem(`genyUiMode:${userId}`);
      if (isAdmin) adminPick = sessionStorage.getItem(adminPickKey);
      const t = localStorage.getItem(`genyV3Theme:${userId}`);
      if (t === 'dark' || t === 'light') storedTheme = t;
    } catch {
      // ignore storage errors
    }

    const effectiveMode = isAdmin
      ? adminPick === 'classic' || adminPick === 'guided' || adminPick === 'v3'
        ? adminPick
        : 'v3'
      : localMode === 'classic' || localMode === 'guided' || localMode === 'v3'
        ? localMode
        : initialUiMode || 'guided';

    if (isStaff && effectiveMode === 'v3') {
      setIsV3(true);
      setTheme(storedTheme);
      document.documentElement.dataset.ui = 'v3';
      document.documentElement.dataset.v3Theme = storedTheme;
      try {
        localStorage.setItem(`genyUiMode:${userId}`, 'v3');
        localStorage.setItem('genyUiLastMode', 'v3');
        localStorage.setItem('genyV3LastTheme', storedTheme);
      } catch {
        // ignore storage errors
      }
    } else {
      setIsV3(false);
      delete document.documentElement.dataset.v3Theme;
      if (effectiveMode === 'classic' || effectiveMode === 'guided') {
        document.documentElement.dataset.ui = effectiveMode;
        try {
          localStorage.setItem('genyUiLastMode', effectiveMode);
        } catch {
          // ignore storage errors
        }
      }
    }
  }, [userId, isAdmin, isStaff, adminPickKey, initialUiMode]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  function toggleTheme() {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.v3Theme = next;
    try {
      localStorage.setItem(`genyV3Theme:${userId}`, next);
      localStorage.setItem('genyV3LastTheme', next);
    } catch {
      // ignore
    }
  }

  function switchBackTo(mode: 'guided' | 'classic') {
    try {
      localStorage.setItem(`genyUiMode:${userId}`, mode);
      localStorage.setItem('genyUiLastMode', mode);
      if (isAdmin) sessionStorage.setItem(adminPickKey, mode);
    } catch {
      // ignore
    }
    delete document.documentElement.dataset.v3Theme;
    document.documentElement.dataset.ui = mode;
    setIsV3(false);
  }

  async function handleSignOut() {
    try {
      localStorage.removeItem('genyUiLastMode');
      localStorage.removeItem('genyV3LastTheme');
      sessionStorage.removeItem(adminPickKey);
    } catch {
      // ignore
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = '/login';
  }

  if (!isV3) {
    return <>{children}</>;
  }

  const initial = (firstName || email || 'G').trim().charAt(0).toUpperCase() || 'G';

  return (
    <div className="wrap v3-reto-wrap">
      {mobileOpen ? (
        <div
          className="v3-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`v3-sidebar${mobileOpen ? ' open' : ''}`}
        aria-label="Navegación principal V3"
      >
        <div className="v3-side-head">
          <a href="/#inicio" className="logo" aria-label="Ir al inicio">
            <svg viewBox="0 0 46 40" aria-hidden="true">
              <path d="M23 2 44 38H33L23 20 13 38H2Z" fill="#8CFF2E" />
              <path d="M23 20 33 38H13Z" fill="#3E8F00" />
            </svg>
            <span>
              <span className="t">
                GENY <span className="pro">LAB</span>
              </span>
              <span className="by">by INGRESARIOS</span>
            </span>
          </a>
          <button
            type="button"
            className="v3-side-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={16} />
          </button>
        </div>

        <div className="v3-side-plan">
          <span className={`plan-pill ${planTier === 'pro' ? 'pro' : 'core'}`}>
            {planLabel}
          </span>
        </div>

        <div className="v3-side-cta">
          <a href="/#trading" className="v3-add-trade">
            + Nueva operación
          </a>
        </div>

        <div className="v3-side-scroll">
          {SIDEBAR_GROUPS.map((grp) => (
            <div className="v3-side-group" key={grp.label}>
              <div className="v3-side-lbl">{grp.label}</div>
              <nav className="v3-side-nav" aria-label={grp.label}>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.key === 'reto21';
                  const allowed =
                    isStaff ||
                    !Array.isArray(allowedTools) ||
                    allowedTools.length === 0 ||
                    allowedTools.includes(item.key);
                  return (
                    <a
                      key={item.key}
                      href={item.href}
                      className={allowed ? undefined : 'is-locked'}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon size={16} />
                      <span>{item.label}</span>
                      {!allowed ? (
                        <Lock size={13} className="v3-lock-ic" aria-hidden="true" />
                      ) : null}
                    </a>
                  );
                })}
                {grp.label === 'Trading' && role === 'admin' ? (
                  <a href="/genychart" onClick={() => setMobileOpen(false)}>
                    <BarChart3 size={16} />
                    <span>GenyChart</span>
                  </a>
                ) : null}
              </nav>
            </div>
          ))}
        </div>

        <div className="v3-side-foot">
          {isStaff ? (
            <a href="/admin" className="v3-admin-link">
              Cambiar a vista Admin
            </a>
          ) : null}
          <div className="v3-user-card">
            {avatarId ? (
              <div
                className="v3-user-av"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: getAvatarSvg(avatarId) }}
              />
            ) : (
              <div className="v3-user-av" aria-hidden="true">
                {initial}
              </div>
            )}
            <div className="v3-user-meta">
              <div className="v3-user-name">{rankingAlias || firstName || 'Alumno'}</div>
              <div className="v3-user-email">{email}</div>
            </div>
          </div>
          <div className="v3-foot-actions">
            <a href="/mi-cuenta" className="btn sm ghost">
              Mi cuenta
            </a>
            <button type="button" className="btn sm ghost" onClick={handleSignOut}>
              Salir
            </button>
          </div>
        </div>
      </aside>

      <header className="top">
        <div className="inline" style={{ gap: 10 }}>
          <button
            type="button"
            className="v3-mob-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú"
          >
            <Menu size={18} />
          </button>
          <span className="v3-crumb">Reto 1K - 10K</span>
        </div>

        <div className="icons">
          <button
            type="button"
            className="v3-theme-btn"
            onClick={toggleTheme}
            aria-label="Cambiar tema claro u oscuro"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
          </button>

          <div className="mode-switch" role="group" aria-label="Versión de la interfaz">
            <button type="button" onClick={() => switchBackTo('classic')} aria-pressed="false">
              Original
            </button>
            <button type="button" onClick={() => switchBackTo('guided')} aria-pressed="false">
              Nueva
            </button>
            <button type="button" aria-pressed="true">
              V3
            </button>
          </div>
        </div>
      </header>

      <main id="view">{children}</main>
    </div>
  );
}
