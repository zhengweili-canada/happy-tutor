import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupOpen } from "@/lib/repo/users";
import { Sun, Wordmark } from "@/components/Logo";
import { ThemeControls } from "@/components/ThemeControls";

export default async function Home() {
  if (await currentUser()) redirect("/chat");
  const canSignUp = await signupOpen();
  return (
    <main className="min-h-full flex flex-col">
      <header data-scene-top className="px-6 py-5 max-w-6xl mx-auto w-full md:flex md:items-center">
        {/* On phones the theme menu has a row of its own below this one; "contents" makes it one row on wider screens */}
        <div className="flex items-center justify-between md:contents">
          <Wordmark className="text-xl" />
          <nav className="flex gap-3 md:order-last">
            <Link href="/login" className="px-4 py-2 rounded-full font-semibold hover:bg-sun-100">
              Log in
            </Link>
            {canSignUp && (
              <Link
                href="/signup"
                className="px-4 py-2 rounded-full font-semibold bg-ink text-on-ink hover:bg-ink-hover"
              >
                Sign up
              </Link>
            )}
          </nav>
        </div>
        <ThemeControls className="mt-3 justify-end md:mt-0 md:mr-3 md:ml-auto" />
      </header>

      <section className="flex-1 flex flex-col items-center justify-center text-center px-6 pb-16">
        <Sun className="h-28 w-28 mb-6" bob />
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight max-w-2xl">
          A tutor that learns <span className="text-sun-600">your</span> homework
        </h1>
        <p className="mt-5 text-lg text-ink-soft max-w-xl">
          Chat with Happy about math, science, reading and more. Drop in worksheets, class notes or a
          photo of your homework, and Happy helps you work it out step by step - in words that fit your age.
        </p>
        <div className="mt-8 flex gap-3">
          <Link
            href={canSignUp ? "/signup" : "/login"}
            className="px-6 py-3 rounded-full text-lg font-bold bg-sun-400 text-on-sun hover:bg-sun-300 shadow-sm"
          >
            Start learning
          </Link>
          {canSignUp && (
            <Link href="/login" className="px-6 py-3 rounded-full text-lg font-semibold border border-ink/15 hover:bg-card">
              I have an account
            </Link>
          )}
        </div>

        <div data-scene-text className="mt-16 grid sm:grid-cols-3 gap-4 max-w-4xl w-full text-left">
          {[
            ["📎", "Your own library", "Upload PDFs, Word files, notes or photos. Happy reads them and uses them in answers."],
            ["🧒", "Talks your age", "Simple words for little learners, deeper explanations for teens."],
            ["💡", "Hints, not just answers", "Happy asks guiding questions so you really understand."],
          ].map(([icon, title, body]) => (
            <div key={title} className="rounded-2xl bg-card p-5 shadow-sm border border-sun-100">
              <div className="text-2xl">{icon}</div>
              <div className="mt-2 font-bold">{title}</div>
              <div className="mt-1 text-sm text-ink-soft">{body}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
