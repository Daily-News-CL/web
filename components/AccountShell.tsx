import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default function AccountShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 sm:px-10 sm:py-16">
        {children}
      </main>
      <Footer />
    </>
  );
}
