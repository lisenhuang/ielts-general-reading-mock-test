import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Reading Room · IELTS General Training practice', description: 'A private, browser-only reading practice workspace. Start one of two original practice tests immediately and track your progress.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
