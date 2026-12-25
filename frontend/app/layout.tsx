import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Corpus Workbook",
  description: "Filing-to-lesson portal: statements built from SEC filings, every number traceable.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
