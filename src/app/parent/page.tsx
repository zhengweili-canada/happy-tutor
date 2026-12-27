import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ParentLogin } from "@/components/ParentLogin";
import { ParentReport } from "@/components/ParentReport";
import { parentPageOn, parentSignedIn } from "@/lib/parent-auth";
import { familyReport } from "@/lib/tutor/summary";

export const metadata = { title: "For parents · Happy Tutor" };

export default async function ParentPage() {
  // The settings are only known when the app runs, not while it is being built.
  await connection();
  if (!parentPageOn()) notFound();
  if (!(await parentSignedIn())) return <ParentLogin />;
  return <ParentReport family={await familyReport()} />;
}
