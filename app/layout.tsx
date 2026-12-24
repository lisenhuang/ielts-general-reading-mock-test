import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Reading + Writing Room · IELTS General Training practice', description: 'Private IELTS General Training Reading and Writing practice with browser-local progress and attempt history.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
