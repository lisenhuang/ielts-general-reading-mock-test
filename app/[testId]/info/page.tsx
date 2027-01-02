import { notFound } from 'next/navigation';
import { isPrivateTestId, privateTests } from '@/lib/private-tests';
import { isWritingId, writingTests } from '@/lib/writing';

export default async function PracticeInformation({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  const writing = isWritingId(testId);
  const title = writing ? writingTests[testId].title : isPrivateTestId(testId) ? privateTests[testId].title : null;
  if (!title) notFound();

  return <div className="practice-info">
    <header className="practice-info-header"><a href="/">← Back to library</a><span>IELTS GENERAL TRAINING</span></header>
    <main className="practice-info-main">
      <span className="eyebrow">INFORMATION FOR YOUR PRACTICE</span>
      <h1>{title}</h1>
      <p className="practice-info-meta">{writing ? '2 tasks · 60 minutes · Task 1: at least 150 words · Task 2: at least 250 words' : '40 questions · 60 minutes · 3 sections'}</p>
      <section className="practice-info-instructions" aria-labelledby="before-begin">
        <h2 id="before-begin">Before you begin</h2>
        <ul>
          <li>The timer starts only when you click <strong>Start test</strong>. It keeps running when you hide the screen, refresh, or leave. At zero, your attempt is submitted automatically; if you leave, submission happens when you return.</li>
          <li>{writing ? 'Complete both tasks. Allow about 20 minutes for Task 1 and 40 minutes for Task 2. A live word count helps you check the 150-word and 250-word minimums.' : 'Read all three sections and answer all 40 questions. Follow each question’s word limit. Use the question navigator and mark questions for review before submitting.'}</li>
          <li>Select text in the {writing ? 'prompt' : 'passage or questions'} to add highlights and notes. These are saved with your progress.</li>
          <li>Your {writing ? 'writing' : 'answers'} and progress autosave in this browser. Use <strong>Resume</strong> in the library to continue an unfinished attempt with its original timer.</li>
          <li>{writing ? 'When you submit, AI estimates your band and suggests improvements using your writing. This feedback is unofficial. Your responses, word counts and feedback are saved in History in this browser.' : 'After submission, review shows your answers in green for correct and red for incorrect. Correct answers appear only inside Explanation. Use Show in passage to locate supporting evidence.'}</li>
        </ul>
      </section>
      <div className="practice-info-start">
        <div><strong>Ready to begin?</strong><p>Start test opens a fresh, blank attempt. Any unfinished draft is backed up before it is replaced.</p></div>
        <form action={`/${testId}`} method="get"><button className="primary" name="fresh" value="1" type="submit">Start test</button></form>
      </div>
    </main>
  </div>;
}
