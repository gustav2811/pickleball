import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Fraunces } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: "Gustav's Pickle Party",
  description: "Birthday americano at Northcliff Eagles",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#FAF1E2",
};

export default function RootLayout({ children }: { children: React.ReactNode }): React.ReactNode {
  return (
    <html lang="en" className={`${bricolage.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <head>
        {/* apply the remembered format's palette before first paint so there is no flash of the other theme */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var f=localStorage.getItem("americano-format");if(f==="padel"||f==="pickleball")document.documentElement.dataset.format=f}catch(e){}`,
          }}
        />
      </head>
      <body className="mx-auto h-dvh max-w-md overflow-hidden">{children}</body>
    </html>
  );
}
