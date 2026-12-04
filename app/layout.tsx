import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import "./globals.css";

const sans = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  variable: "--font-sans",
  display: "swap",
});

const serif = Noto_Serif_KR({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-serif",
  display: "swap",
});

// 공유 미리보기(og:image)는 절대 주소가 필요합니다. 배포 도메인을 NEXT_PUBLIC_SITE_URL 환경변수로 지정하세요.
// 예) NEXT_PUBLIC_SITE_URL=https://cincinnati.artfrnd.com npm run build
// 지정하지 않으면 Vercel이 빌드 때 넣어 주는 배포 주소를, 그것도 없으면(로컬 개발) localhost를 씁니다.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (vercelHost ? `https://${vercelHost}` : `http://localhost:${process.env.PORT || 3000}`);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "신시내티 미술관전 · 작품 목록",
  description:
    "우에노노모리 미술관 「신시내티 미술관전 — 미국으로 건너간 유럽의 보물」(2026.10.10–2027.1.10) 출품작 84점 한국어 작품 목록",
  openGraph: {
    title: "신시내티 미술관전 · 한국어 작품 목록",
    description: "미국으로 건너간 유럽의 보물 — 우에노노모리 미술관",
    images: ["/img/poster.jpg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#141414",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        {/* 사이트 이전 — 서버 리디렉션(vercel.json)이 없는 곳에서도 새 주소로 보냄 */}
        <meta httpEquiv="refresh" content="0; url=https://artdocent.co.kr/cincinnati-2026" />
        <script
          dangerouslySetInnerHTML={{ __html: `location.replace("https://artdocent.co.kr/cincinnati-2026")` }}
        />
        {/* 글자 크기·화면 모드 설정을 첫 화면에 먼저 적용해 깜빡임을 막음 (app/prefs.ts와 같은 키) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document.documentElement,f=localStorage.getItem('cin-font'),t=localStorage.getItem('cin-theme');if(f==='l'||f==='xl')d.dataset.font=f;d.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch(e){}`,
          }}
        />
      </head>
      <body>
        {children}
        {/* 오프라인 캐시(public/sw.js) — 개발 중(localhost)에는 꺼 둠. 시험하려면 주소에 ?sw=1 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if('serviceWorker' in navigator&&(!/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)||/[?&]sw=1/.test(location.search))){var r=function(){navigator.serviceWorker.register('/sw.js').catch(function(){});};if(document.readyState==='complete')r();else window.addEventListener('load',r);}`,
          }}
        />
      </body>
    </html>
  );
}
