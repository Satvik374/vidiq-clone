export default function Login({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-50">
      <div className="w-full max-w-sm rounded-2xl border bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 h-10 w-10 rounded-xl bg-brand" />
        <h1 className="text-xl font-semibold">TubeBoost</h1>
        <p className="mt-1 text-sm text-slate-500">Optimize your YouTube videos with AI.</p>
        {searchParams.error && (
          <p className="mt-3 text-sm text-red-600">Sign-in failed. Please try again.</p>
        )}
        <a
          href="/api/auth/google/start"
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-dark"
        >
          Sign in with Google
        </a>
        <p className="mt-3 text-xs text-slate-400">Read-only access to your channel.</p>
      </div>
    </main>
  );
}
