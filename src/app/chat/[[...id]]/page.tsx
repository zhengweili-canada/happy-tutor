import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { speechProvider } from "@/lib/config";
import { parentPageOn } from "@/lib/parent-auth";
import { ChatApp } from "@/components/ChatApp";

export const metadata = { title: "Chat · Happy Tutor" };

export default async function ChatPage({ params }: { params: Promise<{ id?: string[] }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  return <ChatApp user={user} initialConversationId={id?.[0] ?? null} voice={speechProvider() !== "off"} parentPage={parentPageOn()} />;
}
