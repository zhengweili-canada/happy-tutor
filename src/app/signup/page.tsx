import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign up · Happy Tutor" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/chat");
  return <AuthForm mode="signup" />;
}
