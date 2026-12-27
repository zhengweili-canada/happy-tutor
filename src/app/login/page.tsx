import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { parentPageOn } from "@/lib/parent-auth";
import { signupOpen } from "@/lib/repo/users";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Log in · Happy Tutor" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/chat");
  return <AuthForm mode="login" canSignUp={await signupOpen()} forParents={parentPageOn()} />;
}
