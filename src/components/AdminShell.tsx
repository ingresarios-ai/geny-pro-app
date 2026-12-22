'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { SignOutButton } from '@/components/SignOutButton';
import {
  ArrowLeft,
  BarChart3,
  Bot,
  CandlestickChart,
  CreditCard,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Users,
  Webhook,
  X,
} from 'lucide-react';

const VALID_TABS = new Set(['ghl', 'pasarelas', 'ia', 'genychart', 'logs']);

function AdminSidebarNav({
  isAdmin,
  onNavigate,
}: {
  isAdmin: boolean;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') || '';
  const currentTab = VALID_TABS.has(rawTab) ? rawTab : 'ghl';

  const generalItems = [
    {
      href: '/admin',
      label: 'Tablero / Resumen',
      icon: LayoutDashboard,
      active: pathname === '/admin',
    },
    {
      href: '/admin/alumnos',
      label: 'Alumnos y Membresías',
      icon: Users,
      active: pathname === '/admin/alumnos' || pathname.startsWith('/admin/alumnos/'),
    },
    {
      href: '/admin/estadisticas',
      label: 'Uso de Herramientas',
      icon: BarChart3,
      active: pathname === '/admin/estadisticas',
    },
    {
      href: '/admin/ruta',
      label: 'Mapa de Ruta',
      icon: MapIcon,
      active: pathname === '/admin/ruta',
    },
  ];

  const configItems = [
    {
      href: '/admin/planes',
      label: 'Planes y Permisos',
      icon: SlidersHorizontal,
      active: pathname === '/admin/planes',
    },
    {
      href: '/admin/integraciones?tab=ghl',
      label: 'GoHighLevel (GHL)',
      icon: Webhook,
      active: pathname === '/admin/integraciones' && currentTab === 'ghl',
    },
    {
      href: '/admin/integraciones?tab=pasarelas',
      label: 'Pasarelas de Pago',
      icon: CreditCard,
      active: pathname === '/admin/integraciones' && currentTab === 'pasarelas',
    },
    {
      href: '/admin/integraciones?tab=ia',
      label: 'Soporte y Geny IA',
      icon: Bot,
      active: pathname === '/admin/integraciones' && currentTab === 'ia',
    },
    {
      href: '/admin/integraciones?tab=genychart',
      label: 'GenyChart (Datos)',
      icon: CandlestickChart,
      active: pathname === '/admin/integraciones' && currentTab === 'genychart',
    },
    {
      href: '/admin/integraciones?tab=logs',
      label: 'Simulador y Logs',
      icon: ScrollText,
      active: pathname === '/admin/integraciones' && currentTab === 'logs',
    },
  ];

  return (
    <div className="adm-side-scroll">
      <div className="adm-side-group">
        <div className="adm-side-lbl">General</div>
        <nav className="adm-side-nav" aria-label="Menú general de administración">
          {generalItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? 'page' : undefined}
                onClick={onNavigate}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {isAdmin ? (
        <div className="adm-side-group">
          <div className="adm-side-lbl">Configuración e Integraciones</div>
          <nav className="adm-side-nav" aria-label="Menú de integraciones y configuración">
            {configItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? 'page' : undefined}
                  onClick={onNavigate}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      ) : null}
    </div>
  );
}

export function AdminShell({
  isAdmin,
  userName,
  userEmail,
  userRole,
  children,
}: {
  isAdmin: boolean;
  userName: string;
  userEmail: string;
  userRole: string;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const initial = (userName || userEmail || 'A').trim().charAt(0).toUpperCase() || 'A';

  useEffect(() => {
    document.documentElement.dataset.adminTheme = 'editorial';
    return () => {
      delete document.documentElement.dataset.adminTheme;
    };
  }, []);

  async function handleSimulateStudent() {
    if (simulating) return;
    setSimulating(true);
    try {
      const res = await fetch('/api/roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_preview' }),
      });
      if (!res.ok) {
        const errJ = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(errJ.error || 'No se pudo reiniciar la vista de prueba.');
        setSimulating(false);
        return;
      }
      window.location.href = '/?preview=v3#inicio';
    } catch {
      window.alert('Error de conexión al preparar la simulación.');
      setSimulating(false);
    }
  }

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <div className="adm-layout">
      {mobileOpen ? (
        <div
          className="adm-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`adm-sidebar${mobileOpen ? ' open' : ''}`}
        aria-label="Barra lateral de administración"
      >
        <div className="adm-side-head">
          <Link href="/admin" className="logo" onClick={() => setMobileOpen(false)}>
            <svg viewBox="0 0 46 40" aria-hidden="true">
              <path d="M23 2 44 38H33L23 20 13 38H2Z" fill="#8CFF2E" />
              <path d="M23 20 33 38H13Z" fill="#3E8F00" />
            </svg>
            <span>
              <span className="t">
                GENY <span className="pro">ADMIN</span>
              </span>
              <span className="by">INGRESARIOS</span>
            </span>
          </Link>

          <button
            type="button"
            className="adm-mob-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>
        </div>

        <div className="adm-mode-banner" role="status">
          <span className="adm-mode-dot" aria-hidden="true" />
          <span>MODO ADMIN · PANEL DE CONTROL</span>
        </div>

        <Suspense fallback={null}>
          <AdminSidebarNav isAdmin={isAdmin} onNavigate={() => setMobileOpen(false)} />
        </Suspense>

        <div className="adm-side-foot">
          <div className="adm-user-card">
            <div className="adm-user-avatar" aria-hidden="true">
              {initial}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="adm-user-name">{userName || 'Equipo'}</div>
              <div className="adm-user-email">{userEmail}</div>
            </div>
            <span className="adm-role-pill">
              {userRole === 'admin' ? 'Admin' : 'Mentor'}
            </span>
          </div>

          <a href="/" className="btn sm ghost" style={{ width: '100%' }}>
            <ArrowLeft size={15} /> Ir a App Alumno
          </a>

          <button
            type="button"
            className="btn sm ghost adm-sim-btn"
            style={{ width: '100%' }}
            onClick={handleSimulateStudent}
            disabled={simulating}
            title="Reinicia solo tu perfil de prueba (sin afectar alumnos) para volver a elegir Novato o Avanzado"
          >
            <RotateCcw size={15} /> {simulating ? 'Preparando vista…' : 'Simular alumno nuevo'}
          </button>

          <SignOutButton className="btn sm ghost adm-signout" />
        </div>
      </aside>

      <div className="adm-main">
        <div className="adm-mob-bar">
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú de administración"
          >
            <Menu size={17} /> Menú
          </button>

          <Link href="/admin" className="adm-mob-title">
            GENY <span>ADMIN</span>
          </Link>

          <a href="/" className="btn sm ghost">
            <ArrowLeft size={14} /> App
          </a>
        </div>

        <main className="adm-content">{children}</main>
      </div>
    </div>
  );
}
