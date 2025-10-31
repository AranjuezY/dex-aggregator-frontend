'use client';

import { useAccount, useConnect, useDisconnect } from 'wagmi';

export default function WalletConnectButton() {
  const { connectors, connect } = useConnect();
  const { isConnected, address } = useAccount();
  const { disconnect } = useDisconnect();

  const injectedConnector = connectors.find((c) => c.id === 'injected');

  if (isConnected) {
    return (
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3 bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 px-4 py-2 rounded-xl shadow-sm">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <span className="text-sm font-medium text-green-700">
            {address?.slice(0, 6)}...{address?.slice(-4)}
          </span>
        </div>
        <button
          onClick={() => disconnect()}
          className="bg-gradient-to-r from-red-500 to-pink-500 hover:from-red-600 hover:to-pink-600 text-white px-4 py-2 rounded-xl font-medium transition-all duration-200 shadow-lg hover:shadow-red-500/25"
        >
          Disconnect
        </button>
      </div>
    );
  }

  // 3. 连接逻辑：
  // 在 V2 中，如果你想连接特定的连接器，需要调用 connect({ connector: ... })
  // 这里假设我们只关注 Injected（浏览器扩展钱包）
  return (
    <button
      onClick={() => {
        // 确保找到了注入式连接器，然后尝试连接它
        if (injectedConnector) {
          connect({ connector: injectedConnector });
        } else {
          // 可选：如果没有找到连接器，可以给用户一个提示
          alert('No injected wallet found. Please install MetaMask or another browser wallet.');
        }
      }}
      className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 text-white px-6 py-3 rounded-xl font-medium transition-all duration-200 shadow-lg hover:shadow-blue-500/25"
    >
      <div className="flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M17.778 8.222c-4.296-4.296-11.26-4.296-15.556 0A1 1 0 01.808 6.808c5.076-5.077 13.308-5.077 18.384 0a1 1 0 01-1.414 1.414zM14.95 11.05a7 7 0 00-9.9 0 1 1 0 01-1.414-1.414 9 9 0 0112.728 0 1 1 0 01-1.414 1.414zM12.12 13.88a3 3 0 00-4.242 0 1 1 0 01-1.415-1.415 5 5 0 017.072 0 1 1 0 01-1.415 1.415zM9 16a1 1 0 011-1h.01a1 1 0 110 2H10a1 1 0 01-1-1z" clipRule="evenodd" />
        </svg>
        Connect Wallet
      </div>
    </button>
  );
}
