export default function SetupNotice() {
  return (
    <div className="mx-auto max-w-lg p-8">
      <div className="rounded-xl border border-orange-200 bg-orange-50 p-6">
        <h1 className="text-lg font-bold">Supabase is not configured</h1>
        <p className="mt-2 text-sm">Copy <code>.env.example</code> to <code>.env</code>, fill in your project URL and anon key, then restart <code>npm run dev</code>. Sign-in and shop data stay unavailable until then.</p>
      </div>
    </div>);
}
