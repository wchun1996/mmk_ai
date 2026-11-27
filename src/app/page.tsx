import ChatBox from "@/components/ChatBox";

// Standalone chat page (e.g. chat.mmkind.com.my). Full screen on phones, centred card on desktop.
export default function Home() {
  return (
    <main className="flex h-dvh items-stretch justify-center bg-gray-100 sm:items-center sm:p-6">
      <div className="h-full w-full overflow-hidden sm:h-[min(760px,100%)] sm:max-w-md sm:rounded-2xl sm:border sm:border-gray-200 sm:shadow-xl">
        <ChatBox />
      </div>
    </main>
  );
}
