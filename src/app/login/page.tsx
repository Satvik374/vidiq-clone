export default function Login({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand/20 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
      </div>
      <div className="relative grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-md animate-fade-in rounded-2xl border border-white/10 bg-white/[0.04] p-8 shadow-2xl backdrop-blur-xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-lg">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="m10 8 6 4-6 4V8z" />
                <rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">TubeBoost</h1>
              <p className="text-xs text-slate-400">YouTube AI Optimizer</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-white">Grow your channel with AI</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Connect your YouTube channel to get AI-optimized titles, descriptions, and tags — with a
            transparent optimization score for every video and Short.
          </p>

          {searchParams.error && (
            <div className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
              Sign-in failed. Please try again.
            </div>
          )}

          <a
            href="/api/auth/google/start"
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 font-semibold text-slate-800 shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
            </svg>
            Sign in with Google
          </a>
          <p className="mt-4 text-center text-xs text-slate-500">
            Read-only access to your channel. We never post on your behalf.
          </p>
        </div>
      </div>
    </main>
  );
}
