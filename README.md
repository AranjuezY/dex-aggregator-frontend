# 🌐 DEX Aggregator - Frontend Module

## 📋 Overview

This repository contains the **Next.js** frontend application for the DEX Aggregator project. It provides a user-friendly interface for connecting a wallet, viewing token balances, and executing token swaps via the deployed **`DexAggregator.sol`** smart contract.

The application leverages the optimal swap path calculated by the **backend service** (not included here) and uses the results to construct and propose the final on-chain transaction to the user.

-----

## 💻 Tech Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | **Next.js** (App Router) | The React framework for production, providing routing and server-side capabilities. |
| **Language** | **TypeScript** | Enhances code quality and developer experience with static typing. |
| **Styling** | **Tailwind CSS** | A utility-first CSS framework for rapid UI development. |
| **Web3** | **wagmi** / **viem** | A powerful collection of React Hooks for Ethereum and the underlying low-level interface for seamless blockchain interaction. |

-----

## ⚙️ Project Structure

```
dex-aggregator-frontend/
├── public/                 # Static assets
├── src/
│   ├── app/                # Next.js App Router (pages, layouts)
│   │   ├── (root)/         # Root layout and components
│   │   └── swap/           # Main swap page
│   ├── components/         # Reusable UI components (e.g., WalletConnectButton)
│   ├── hooks/              # Custom React/wagmi hooks
│   ├── providers/          # Web3 connection and theme providers
│   └── types/              # TypeScript definitions
├── .env.local.example      # Environment variables template
└── package.json            # Project dependencies
```

-----

## 🚀 Quick Start

### Prerequisites

  - **Node.js** (v18+)
  - **yarn** or **npm**

### 1\. Installation

```bash
# Clone the repository
git clone <your-repo-link>
cd dex-aggregator-frontend

# Install dependencies
yarn install
# or
npm install
```

### 2\. Environment Configuration

Create a `.env.local` file by copying the example and filling in the details.

```bash
# .env.local
NEXT_PUBLIC_INFURA_API_KEY=your_alchemy_api_key_or_equivalent
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_walletconnect_project_id

# The address of your deployed DexAggregator.sol contract (e.g., on Sepolia)
NEXT_PUBLIC_AGGREGATOR_CONTRACT_ADDRESS=0x...
```

### 3\. Development

```bash
# Start the local development server (usually on http://localhost:3000)
yarn dev
# or
npm run dev
```

-----

## 🔑 Core Features

### 1\. Wallet Connection

Uses `wagmi` to allow users to securely connect their Ethereum wallet (e.g., MetaMask, WalletConnect).

### 2\. Token Selection & Balance Check

The user can select the **input** and **output** tokens for the swap. The application will use `wagmi`/`viem` to:

  - Read the user's **token balance** for the selected input token.
  - Check the user's current **allowance** for the `DexAggregator.sol` contract to spend their tokens (using the `SafeERC20` pattern).

### 3\. Swap Quote Generation (Mocked/Backend Integration)

The frontend will interact with the **off-chain backend service** (via a REST API or similar) which is responsible for:

1.  Calling the **`getAmountsOut()`** view function on various DEX routers.
2.  Running the **multi-DEX routing algorithm** to find the optimal path.
3.  Returning the complete swap route and the final expected output amount.

### 4\. Swap Execution

The user is guided through two steps before the final swap:

#### Step A: Token Approval

If the allowance for the input token is less than the swap amount, the user is prompted to approve the `DexAggregator.sol` contract to spend their tokens by calling the **`approve()`** function on the input token's contract.

#### Step B: Atomic Swap

The final step executes the core logic by calling the **`swapExactTokensForTokens()`** function on the deployed `DexAggregator.sol` contract, passing the route, input amount, and minimum acceptable output amount.

-----

## 🤝 Next Steps & Scalability

| Area | Description | Future Enhancement |
| :--- | :--- | :--- |
| **Routing** | Currently relies on a single backend endpoint for quotes. | Implement **live quote updates** as input amount changes. |
| **DEX Support** | Focused on Uniswap V2 compatible DEXes (as per contract interface). | Extend UI to show **multi-hop/split routes** provided by the backend. |
| **Feedback** | Basic transaction status feedback. | Implement **real-time transaction tracking** and detailed error display (using the custom Solidity errors like `InsufficientOutputAmount`). |
| **UX** | Standard swap interface. | Add a **Settings** menu for slippage tolerance and transaction deadline control. |

-----

## 📄 License

MIT License (See main project `LICENSE` file for details)
