import Writing from '@/components/Writing';
import { isWritingId } from '@/lib/writing';
import { notFound } from 'next/navigation';
import C19 from '@/components/C19';
import { isPrivateTestId } from '@/lib/private-tests';
export default async function Page({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  if (isWritingId(testId)) return <Writing key={testId} testId={testId} />;
  if (!isPrivateTestId(testId)) notFound();
  return <C19 key={testId} testId={testId} />;
}
