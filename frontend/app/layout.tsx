import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Serif, Work_Sans } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";

const sans = Work_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const display = Instrument_Serif({ subsets: ["latin"], weight: ["400"], variable: "--font-display" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Corpus",
  description: "Real data. Real desks. Finance training on SEC filings and official market data, every number traceable.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${display.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var m=new URLSearchParams(location.search).get("theme")||localStorage.getItem("corpus.theme")||"system";document.documentElement.dataset.theme=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
