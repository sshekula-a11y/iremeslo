import type { NextConfig } from "next";
import "./scripts/copy-ocr-assets.mjs"; // soubory pro čtení účtenek z fotky do public/ocr (při každém sestavení i vývoji)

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
    return [{ source: "/app/klienti", destination: "/app/zakaznici", permanent: true }];
  },
};

export default nextConfig;
