import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-24">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <Link href="/" className="link mt-4 inline-block">Back to overview</Link>
    </div>
  );
}
