'use client';

import { Clock, MessageCircle } from 'lucide-react';

export interface ExpiringSoonBannerProps {
  expiresAt: string;
  daysUntilExpiry: number;
  planTier?: 'core' | 'pro';
  planLabel: string;
  supportUrl?: string;
  renewalUrl?: string;
  compact?: boolean;
  noTopMargin?: boolean;
}

function safeExternalHttpUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function ExpiringSoonBanner({
  expiresAt,
  daysUntilExpiry,
  planTier = 'pro',
  planLabel,
  supportUrl,
  renewalUrl,
  compact = false,
  noTopMargin = false,
}: ExpiringSoonBannerProps) {
  const validSupportUrl = safeExternalHttpUrl(supportUrl);
  const validRenewalUrl = safeExternalHttpUrl(renewalUrl);
  const actionUrl = validSupportUrl || validRenewalUrl;

  const formattedDate = Number.isNaN(Date.parse(expiresAt))
    ? ''
    : new Date(expiresAt).toLocaleDateString('es', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });

  const remainingText =
    daysUntilExpiry <= 1 ? 'en menos de 24 horas' : `en ${daysUntilExpiry} días`;
  const modulesText =
    planTier === 'core'
      ? 'tu bitácora, Radar y tu progreso del Reto 1K - 10K'
      : 'tu bitácora, Radar, estrategias y tu progreso del Reto 1K - 10K';

  return (
    <div
      className={`banner expiring-banner${compact ? ' compact' : ''}`}
      style={noTopMargin ? { marginTop: 0 } : undefined}
      role="status"
      aria-live="polite"
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 320px' }}>
        <Clock size={18} color="var(--amber)" style={{ flexShrink: 0 }} />
        <span>
          <b>
            Tu suscripción a {planLabel} vence {remainingText}
            {formattedDate ? ` (${formattedDate})` : ''}.
          </b>{' '}
          Para seguir disfrutando sin interrupciones de {modulesText}, contacta a nuestro equipo de
          soporte y renueva tu acceso a tiempo.
        </span>
      </span>

      {actionUrl ? (
        <a
          href={actionUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn sm expiring-cta"
        >
          <MessageCircle size={15} />
          {validSupportUrl ? 'Contactar a soporte para renovar' : 'Renovar suscripción'}
        </a>
      ) : null}
    </div>
  );
}
