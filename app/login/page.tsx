import { safeDestination } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  return <main className="login-shell"><section className="login-card">
    <span className="eyebrow">IELTS General Training Mock Tests</span>
    <h1>Candidate login</h1>
    <p className="login-instruction">Enter the password to log in.</p>
    <form action="/api/login" method="post">
      <input type="hidden" name="next" value={safeDestination(params.next)} />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={1024} aria-describedby={params.error ? 'login-error' : undefined} />
      {params.error && <p id="login-error" className="danger-text" role="alert">Login failed. Please try again.</p>}
      <button className="primary" type="submit">Log in</button>
    </form>
  </section></main>;
}
