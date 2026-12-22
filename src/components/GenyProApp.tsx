'use client';

import { useEffect } from 'react';
import Script from 'next/script';
import { createClient } from '@/lib/supabase/client';
import { ExpiringSoonBanner } from '@/components/ExpiringSoonBanner';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    __GENY_SIGNOUT__?: () => Promise<void>;
    bootGenyPro?: (boot: Record<string, unknown>) => void;
  }
}

export interface GenyProAppProps {
  userId: string;
  email: string;
  firstName: string;
  role: string;
  membershipLabel: string;
  planTier: 'core' | 'pro';
  planLabel: string;
  planSlug?: string;
  allowedTools?: string[];
  allowedRadarUniverses?: string[];
  learningPath?: 'roadmap' | 'advanced' | null;
  rankingAlias?: string;
  avatarId?: string;
  upgradeUrl: string;
  retoDays: number;
  isGracePeriod: boolean;
  graceEndsAt: string | null;
  isExpiringSoon?: boolean;
  expiresAt?: string | null;
  daysUntilExpiry?: number | null;
  supportWhatsappUrl?: string;
  renewalUrlWhop: string;
  renewalUrlHotmart: string;
  initialState: Record<string, unknown> | null;
}

export function GenyProApp({
  userId,
  email,
  firstName,
  role,
  membershipLabel,
  planTier,
  planLabel,
  planSlug,
  allowedTools,
  allowedRadarUniverses,
  learningPath,
  rankingAlias,
  avatarId,
  upgradeUrl,
  retoDays,
  isGracePeriod,
  graceEndsAt,
  isExpiringSoon = false,
  expiresAt = null,
  daysUntilExpiry = null,
  supportWhatsappUrl = '',
  renewalUrlWhop,
  renewalUrlHotmart,
  initialState,
}: GenyProAppProps) {
  useEffect(() => {
    window.__GENY_SIGNOUT__ = async () => {
      try {
        localStorage.removeItem('genyUiLastMode');
        localStorage.removeItem('genyV3LastTheme');
      } catch {
        // ignore storage errors
      }
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.href = '/login';
    };

    if (typeof window.bootGenyPro === 'function') {
      window.bootGenyPro({
        userId,
        email,
        firstName,
        role,
        membershipLabel,
        planTier,
        planLabel,
        planSlug,
        allowedTools,
        allowedRadarUniverses,
        learningPath,
        rankingAlias,
        avatarId,
        upgradeUrl,
        retoDays,
        initialState,
      });
    }
  }, [userId, email, firstName, role, membershipLabel, planTier, planLabel, planSlug, allowedTools, allowedRadarUniverses, learningPath, rankingAlias, avatarId, upgradeUrl, retoDays, initialState]);

  const isStaff = role === 'admin' || role === 'mentor';
  const renewLink = renewalUrlWhop || renewalUrlHotmart;

  return (
    <>
      <div className="wrap">
        <div className="v3-backdrop" id="v3Backdrop" hidden />
        <aside className="v3-sidebar" id="v3Sidebar" aria-label="Navegación principal V3" hidden />

        <header className="top">
          <button
            type="button"
            className="v3-mob-btn"
            id="v3MobBtn"
            aria-label="Abrir menú"
            aria-expanded="false"
            hidden
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>
          <span className="v3-crumb" id="v3Crumb" hidden />

          <button type="button" className="logo" data-go="inicio" aria-label="Ir al inicio">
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
          </button>

          <nav className="tabs" id="tabs" aria-label="Módulos" />

          <div className="icons">
            {isStaff ? (
              <a
                href="/admin"
                className="btn sm ghost"
                style={{ borderColor: 'rgba(140,255,46,.5)', color: 'var(--lime)' }}
                title="Abrir Panel de Administración"
              >
                <ShieldCheck size={16} />
                Admin
              </a>
            ) : null}

            <button
              type="button"
              className="v3-theme-btn"
              id="v3ThemeBtn"
              aria-label="Cambiar tema claro u oscuro"
              title="Cambiar entre modo claro y oscuro en V3"
              hidden
            />

            <div
              className="mode-switch"
              id="modeSwitch"
              role="group"
              aria-label="Versión de la interfaz"
              title={
                isStaff
                  ? 'Cambia en cualquier momento entre la versión Original, Nueva y V3'
                  : 'Cambia en cualquier momento entre la versión Original y Nueva'
              }
            >
              <button type="button" data-ui="classic" aria-pressed="false">
                Original
              </button>
              <button type="button" data-ui="guided" aria-pressed="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
                Nueva
              </button>
              {isStaff ? (
                <button type="button" data-ui="v3" aria-pressed="false">
                  V3
                </button>
              ) : null}
            </div>

            <button type="button" className="ibtn" id="bell" aria-label="Avisos" aria-expanded="false">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />
              </svg>
              <span className="dot" id="bellDot" hidden />
            </button>

            <button type="button" className="ibtn" id="me" aria-label="Mi cuenta" aria-expanded="false">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="10" />
                <circle cx="12" cy="10" r="3.5" />
                <path d="M5.5 19c1.5-3 4-4 6.5-4s5 1 6.5 4" />
              </svg>
            </button>

            <div className="pop" id="pop" hidden />
          </div>
        </header>

        {isGracePeriod ? (
          <div className="banner danger-banner">
            <span>
              <b>Aviso de suscripción:</b> Tu último cobro está pendiente. Tienes acceso de cortesía
              {graceEndsAt
                ? ` hasta el ${new Date(graceEndsAt).toLocaleDateString('es', {
                    day: 'numeric',
                    month: 'long',
                  })}`
                : ''}{' '}
              mientras se actualiza tu método de pago.
            </span>
            {renewLink ? (
              <a
                href={renewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn sm danger"
              >
                Actualizar pago
              </a>
            ) : null}
          </div>
        ) : null}

        {!isGracePeriod && isExpiringSoon && expiresAt && daysUntilExpiry != null ? (
          <ExpiringSoonBanner
            expiresAt={expiresAt}
            daysUntilExpiry={daysUntilExpiry}
            planTier={planTier}
            planLabel={planLabel}
            supportUrl={supportWhatsappUrl}
            renewalUrl={renewLink}
          />
        ) : null}

        <div className="banner" id="demo" hidden>
          <span>Estás viendo datos de ejemplo para que explores cómo funciona Geny Lab.</span>
          <button type="button" className="btn sm" data-act="clearDemo">
            Empezar con mis datos
          </button>
        </div>

        <main id="view" aria-live="polite" />
      </div>

      <nav className="mob-tabs" id="mobTabs" aria-label="Navegación móvil" hidden />

      <button
        type="button"
        className="geny-fab"
        id="genyFab"
        aria-label="Abrir consola Geny AI"
        aria-expanded="false"
        aria-controls="genyDrawer"
        hidden
      >
        <span className="g-led" aria-hidden="true" />
        <span>Geny AI</span>
      </button>

      <dialog className="geny-drawer" id="genyDrawer" aria-label="Consola Geny AI">
        <div className="geny-drawer-scroller" id="genyDrawerScroller">
          <div className="geny-drawer-sheet" id="genyDrawerSheet">
            <div className="geny-drawer-head">
              <div className="inline" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <div className="geny-drawer-avatar" id="dAvatar" />
                <div>
                  <strong>Geny AI · Co-Pilot</strong>
                  <span className="muted" style={{ display: 'block', fontSize: 12 }}>
                    Co-Pilot cuantitativo · consulta o ejecuta registros
                  </span>
                </div>
              </div>
              <div className="inline" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn sm ghost"
                  id="genyDrawerFull"
                  title="Abrir consola en pantalla completa"
                >
                  Expandir
                </button>
                <button
                  type="button"
                  className="x"
                  id="genyDrawerClose"
                  aria-label="Cerrar panel de Geny AI"
                  autoFocus
                  style={{ fontSize: 18, padding: '4px 8px' }}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="chips geny-drawer-chips" id="dChips" />
            <div className="msgs" id="dMsgs" />
            <form className="compose" id="dCompose">
              <textarea
                id="dQ"
                placeholder="Pregúntale a Geny o pídele registrar algo…"
                aria-label="Mensaje para Geny"
              />
              <button className="btn" id="dSend" type="submit">
                Enviar
              </button>
            </form>
          </div>
        </div>
      </dialog>

      <div id="modalRoot" />
      <div className="toast" id="toast" role="status" hidden />

      <Script
        src="/vendor/lightweight-charts.js"
        strategy="afterInteractive"
      />
      <Script
        src="/vendor/xlsx.full.min.js"
        strategy="afterInteractive"
      />
      <Script
        src="/geny-engine.js?v=20261222p"
        strategy="afterInteractive"
        onReady={() => {
          if (typeof window.bootGenyPro === 'function') {
            window.bootGenyPro({
              userId,
              email,
              firstName,
              role,
              membershipLabel,
              planTier,
              planLabel,
              planSlug,
              allowedTools,
              allowedRadarUniverses,
              learningPath,
              rankingAlias,
              avatarId,
              upgradeUrl,
              retoDays,
              initialState,
            });
          }
        }}
      />
    </>
  );
}

