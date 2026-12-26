import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Corpus Workbook",
  description: "Filing-to-lesson portal: statements built from SEC filings, every number traceable.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var m=new URLSearchParams(location.search).get("theme")||localStorage.getItem("corpus.theme")||"system";document.documentElement.dataset.theme=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
