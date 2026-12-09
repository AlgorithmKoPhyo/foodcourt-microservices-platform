import './globals.css';
import { FoodCourtProvider } from '@/context/FoodCourtContext';

export const metadata = {
  title: 'Food Court Management System',
  description: 'Multi-stall QR ordering, real-time KDS, billing, and audit platform',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <FoodCourtProvider>{children}</FoodCourtProvider>
      </body>
    </html>
  );
}
