'use client';

import { WagmiProvider, createConfig, http, Chain } from 'wagmi';
import { mainnet } from 'wagmi/chains';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { injected } from 'wagmi/connectors';

const queryClient = new QueryClient();

const anvilMainnetFork: Chain = {
  id: 1, 
  name: 'Anvil Local Mainnet Fork',
  rpcUrls: {
    default: {
      http: ['http://127.0.0.1:8545'],
    },
  },
  nativeCurrency: mainnet.nativeCurrency,
  blockExplorers: mainnet.blockExplorers,
  contracts: mainnet.contracts,
  testnet: true,
};

const config = createConfig({
  autoConnect: true,
  connectors: [
    injected(),
  ],
  chains: [anvilMainnetFork],
  transports: {
    [anvilMainnetFork.id]: http('http://127.0.0.1:8545')
  },
});

export function Web3Provider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </WagmiProvider>
  );
}