import { JoiningFormScreen } from "@/components/onboarding/joining/JoiningFormScreen";

export const metadata = {
  title: "Your joining form",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:py-10">
      <JoiningFormScreen token={token} />
    </main>
  );
}
