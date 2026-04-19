export const metadata = { title: "AeroNex API", description: "AeroNex shared backend" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html><body>{children}</body></html>;
}
