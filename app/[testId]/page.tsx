import { notFound } from 'next/navigation';
import C19 from '@/components/C19';
import { isPrivateTestId } from '@/lib/private-tests';
export default async function Page({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  if (!isPrivateTestId(testId)) notFound();
  return <C19 key={testId} testId={testId} />;
}
