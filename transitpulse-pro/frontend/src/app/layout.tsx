import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TransitPulse — Live Public Transport & Seat Finder',
  description: 'Two-sided real-time public transport platform powered by Spring Boot, PostgreSQL/PostGIS, WebSockets, and Next.js.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
