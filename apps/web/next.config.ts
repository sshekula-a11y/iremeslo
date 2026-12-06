import type { NextConfig } from "next";
import "./scripts/copy-ocr-assets.mjs"; // soubory pro čtení účtenek z fotky do public/ocr (při každém sestavení i vývoji)

/** Dřívější stránka /remeslnici/<profese> → obor v katalogu. */
const PROFESSION_REDIRECTS: [string, string][] = [
  ["instalater", "remeslne-prace/instalateri"],
  ["topenar", "remeslne-prace/topenari"],
  ["plynar", "remeslne-prace/plynari"],
  ["elektrikar", "elektro-energetika/elektroinstalace"],
  ["fotovoltaika", "elektro-energetika/fotovoltaika"],
  ["pokryvac", "stavebnictvi/strechy"],
  ["klempir", "stavebnictvi/strechy"],
  ["tesar", "remeslne-prace/tesari"],
  ["truhlar", "drevo-nabytek-interiery/truhlarstvi"],
  ["zednik", "stavebnictvi/zednicke-prace"],
  ["sadrokartonar", "remeslne-prace/sadrokartonari"],
  ["rekonstrukce-bytu", "stavebnictvi/rekonstrukce-bytu-domu"],
  ["malir", "remeslne-prace/maliri-naterace"],
  ["naterac", "remeslne-prace/maliri-naterace"],
  ["fasadnik", "stavebnictvi/fasady-zatepleni"],
  ["obkladac", "remeslne-prace/obkladaci"],
  ["podlahar", "remeslne-prace/podlahari"],
  ["zahradnik", "zahrada-zemedelstvi/zahradnicke-sluzby"],
  ["uklid", "cisteni-uklid/uklid-domacnosti"],
  ["zamecnik", "remeslne-prace/zamecnici"],
  ["hodinovy-manzel", "remeslne-prace/hodinovy-manzel"],
  ["cisteni-strech-fasad-dlazby", "cisteni-uklid/cisteni-dlazeb"],
  ["renovace-exterieru", "cisteni-uklid/cisteni-strech"],
  ["automobilovy-prumysl", "auto-moto/automobilovy-prumysl"],
];

const nextConfig: NextConfig = {
  // Sdílený balíček s výpočty (TypeScript bez sestavení)
  transpilePackages: ["@iremeslo/core"],
  // Styly zpracovává postcss.config.mjs (Tailwind + rozbalení @layer pro starší Safari).
  poweredByHeader: false,
  // pdf.js (čtení převzatých faktur v PDF) běží na serveru jako běžný balíček Node, ne přes bundler.
  serverExternalPackages: ["pdfjs-dist"],
  // převzaté faktury se na server posílají po jedné (PDF bývá do pár MB)
  experimental: { serverActions: { bodySizeLimit: "12mb" } },
  // „Klienti“ se přejmenovali na „Zákazníci“ – staré odkazy a záložky dál fungují.
  // Bezpečnostní hlavičky: stránky nejde vložit do cizího webu (ochrana podpisu a aplikace před clickjackingem),
  // jen HTTPS, prohlížeč nehádá typ souboru. Na stránkách s tajným kódem v adrese se adresa nepředává dál.
  async headers() {
    const tokenPage = [{ key: "Referrer-Policy", value: "no-referrer" }];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
        ],
      },
      ...["/podpis/:path*", "/nabidka/:path*", "/overeni", "/poptavky/sprava", "/prihlaseni/nove-heslo", "/pozvanka", "/hodnoceni", "/upozorneni/:path*"]
        .map((source) => ({ source, headers: tokenPage })),
    ];
  },
  async redirects() {
    return [
      { source: "/app/klienti", destination: "/app/zakaznici", permanent: true },
      // Dřívější stránky „profesí“ nahradil katalog oborů (/obory) – trvalé přesměrování kvůli vyhledávačům.
      ...PROFESSION_REDIRECTS.map(([slug, path]) => ({ source: `/remeslnici/${slug}`, destination: `/obory/${path}`, permanent: true })),
      { source: "/remeslnici/:rest*", destination: "/obory", permanent: true },
      // Obor poptávek „Průmysl a služby pro firmy“ zrušen (migrace 078) – nahradil ho katalog oborů.
      { source: "/poptavky/prumysl-a-sluzby-pro-firmy/:kraj*", destination: "/poptavky", permanent: true },
      { source: "/ssh/profese/:rest*", destination: "/ssh/katalog", permanent: true },
    ];
  },
};

export default nextConfig;
