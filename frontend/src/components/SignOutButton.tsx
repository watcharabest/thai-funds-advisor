"use client";

import { useState } from "react";

export function SignOutButton() {
  const [submitting, setSubmitting] = useState(false);

  return (
    <form
      action="/auth/signout"
      method="post"
      onSubmit={() => setSubmitting(true)}
    >
      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg border border-zinc-800 bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:opacity-60 sm:px-3"
      >
        {submitting ? "Signing out…" : "Sign Out"}
      </button>
    </form>
  );
}
