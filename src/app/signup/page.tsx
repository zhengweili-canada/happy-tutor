import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { signupOpen } from "@/lib/repo/users";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign up · Happy Tutor" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/chat");
  if (!(await signupOpen())) redirect("/login");
  return <AuthForm mode="signup" />;
}
