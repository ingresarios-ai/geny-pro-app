import type { Metadata, Viewport } from 'next';
import { Syne, DM_Sans, DM_Mono, Inter } from 'next/font/google';
import './globals.css';

const syne = Syne({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-syne',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-dm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Geny Lab · INGRESARIOS',
  description: 'Geny Lab: tu mentora de inteligencia financiera, trading y alto rendimiento.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#070A0E',
};

const UI_BOOT_SCRIPT = `(function(){try{var p=location.pathname||'/';if(p==='/admin'||p.indexOf('/admin/')===0){document.documentElement.dataset.adminTheme='editorial';return;}if(p!=='/'&&p!=='/reto21'&&p.indexOf('/reto21/')!==0&&p!=='/mi-cuenta'&&p.indexOf('/mi-cuenta/')!==0)return;var pick=null;for(var s=0;s<sessionStorage.length;s++){var sk=sessionStorage.key(s);if(sk&&sk.indexOf('genyUiSessionPick:')===0){var sv=sessionStorage.getItem(sk);if(sv==='classic'||sv==='guided'){pick=sv;break;}}}if(pick){document.documentElement.dataset.ui=pick;delete document.documentElement.dataset.v3Theme;return;}document.documentElement.dataset.ui='v3';var t=localStorage.getItem('genyV3LastTheme');if(!t){for(var j=0;j<localStorage.length;j++){var k2=localStorage.key(j);if(k2&&k2.indexOf('genyV3Theme:')===0){t=localStorage.getItem(k2);break;}}}document.documentElement.dataset.v3Theme=(t==='dark'?'dark':'light');}catch(_){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${syne.variable} ${inter.variable} ${dmSans.variable} ${dmMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_BOOT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

