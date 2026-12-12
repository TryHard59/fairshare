export function AuthLayout({ title, children, footer }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <p className="text-center text-lg font-semibold tracking-tight">FairShare</p>
        <h1 className="mt-6 text-center text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-8 rounded-lg border border-stone-200 bg-white p-6 shadow-xs">
          {children}
        </div>
        <p className="mt-6 text-center text-sm text-stone-600">{footer}</p>
      </div>
    </main>
  );
}
