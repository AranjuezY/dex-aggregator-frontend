import { Web3Provider } from '@/providers/Web3Provider';
import WalletConnectButton from '@/components/WalletConnectButton';
import './globals.css';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Set a default font (if defined in tailwind.config.js) and make the body text accessible.
    <html lang="en" className="text-gray-800 antialiased">
      <body>
        <Web3Provider>
          {/* Main Container: Full screen height with a clean, light gradient background */}
          <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300">
            
            {/* Sticky Header: Adds a shadow and a backdrop blur for a modern, "floating" effect.
              The dark: classes ensure it looks good in a potential dark mode.
            */}
            <header className="sticky top-0 z-10 w-full backdrop-blur-md bg-white/80 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 shadow-sm transition-colors duration-300">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex justify-between items-center">
                
                {/* Logo/Title: Stronger text, possibly with a hover effect */}
                <h1 className="text-2xl font-extrabold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 transition-colors">
                  DEX Aggregator
                </h1>
                
                {/* Wallet Connect Button */}
                <WalletConnectButton />
              </div>
            </header>
            
            {/* Main Content Wrapper:
              - max-w-7xl: Limits width on huge screens.
              - py-12: More vertical padding.
            */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
              
              {/* Content Card/Area:
                This centers the main content and gives it a structured "card" look, 
                common for main application interfaces like a swap widget.
              */}
              <div className="w-full max-w-xl mx-auto bg-white dark:bg-gray-800 p-6 sm:p-8 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700/50">
                 {children}
              </div>
            </main>

            {/* Optional: Add a simple footer for better structure */}
            <footer className="w-full py-4 text-center text-sm text-gray-500 dark:text-gray-600">
                &copy; 2024 DEX Aggregator. Powered by Web3.
            </footer>

          </div>
        </Web3Provider>
      </body>
    </html>
  );
}
