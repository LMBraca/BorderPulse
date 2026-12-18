// Personal page (saved in this browser): keep it out of search results
export const metadata = { robots: { index: false, follow: true } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
