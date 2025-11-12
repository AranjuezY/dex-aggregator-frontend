'use client';

import { useState, useEffect } from 'react';
import {
  useAccount,
  useSimulateContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useReadContract,
} from 'wagmi';
import { parseUnits, formatUnits } from 'viem';
import { useTokenBalance } from '@/hooks/useTokenBalance';

// --- 配置信息 ---
const DEX_AGGREGATOR_ADDRESS = process.env.NEXT_PUBLIC_AGGREGATOR_CONTRACT_ADDRESS as `0x${string}`;
const DAI_DECIMALS = 18; // 假设所有 ERC-20 都是 18 位小数
const ETH_GAS_RESERVE = 0.01;

// 示例代币地址
const TOKEN_ADDRESSES: Record<string, { address: `0x${string}`, decimals: number }> = {
  ETH: { address: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE', decimals: 18 }, // 原生 ETH
  DAI: { address: '0x6B175474E89094C44Da98b954EedeAC495271d0F', decimals: 18 },
  WETH: { address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 },
  // ... 其他代币
};

// 聚合器合约 ABI (移除 quote 函数，保留 swap 函数)
const DEX_AGGREGATOR_ABI = [
  {
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' },
    ],
    name: 'swapExactTokensForTokens',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'nonpayable',
    type: 'function',
  }
] as const;

// 简化的 ERC20 ABI (用于授权)
const ERC20_ABI = [
  {
    inputs: [{ name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }],
    name: 'allowance',
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }],
    name: 'approve',
    outputs: [{ name: 'success', type: 'bool' }],
    stateMutability: 'nonpayable',
    type: 'function',
  },
] as const;

// 最大的 uint256 值 (用于无限授权)
const MAX_UINT256 = BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');

export default function SwapForm() {
  const { address, isConnected } = useAccount();
  const [tokenInSymbol, setTokenInSymbol] = useState('DAI');
  const [tokenOutSymbol, setTokenOutSymbol] = useState('WETH');
  const [amountIn, setAmountIn] = useState('');
  const [amountOutQuote, setAmountOutQuote] = useState('');
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [slippageBps, setSlippageBps] = useState(50); // 50 bps = 0.5% default slippage

  const tokenIn = TOKEN_ADDRESSES[tokenInSymbol];
  const tokenOut = TOKEN_ADDRESSES[tokenOutSymbol];
  const floatAmountIn = parseFloat(amountIn || '0');

  // --- 1. 获取后端报价 (Backend API Call) ---
  const amountInBigInt = floatAmountIn > 0
    ? parseUnits(amountIn, tokenIn.decimals)
    : BigInt(0);

  // 获取报价的函数
  const fetchQuote = async () => {
    if (floatAmountIn > 0 && isConnected && tokenInSymbol !== tokenOutSymbol) {
      setIsQuoteLoading(true);
      try {
        const response = await fetch('http://localhost:8000/api/v1/quote', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount_in_wei: amountInBigInt.toString(),
            token_in: tokenIn.address,
            token_out: tokenOut.address,
            slippage_bps: slippageBps,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          const amountOutBigInt = BigInt(data.expected_amount_out_wei || '0');
          setAmountOutQuote(amountOutBigInt > 0 ? formatUnits(amountOutBigInt, tokenOut.decimals) : '');
        } else {
          setAmountOutQuote('');
        }
      } catch (error) {
        console.error('Failed to fetch quote:', error);
        setAmountOutQuote('');
      } finally {
        setIsQuoteLoading(false);
      }
    } else {
      setAmountOutQuote('');
    }
  };

  // 当输入金额或代币变化时获取报价
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchQuote();
    }, 300); // 防抖延迟

    return () => clearTimeout(timeoutId);
  }, [amountIn, tokenInSymbol, tokenOutSymbol, isConnected, slippageBps]);

  // 计算最小接收量 (amountOutMin) - 应用滑点
  const floatAmountOutQuote = parseFloat(amountOutQuote || '0');
  const slippageMultiplier = (10000 - slippageBps) / 10000; // 转换为乘数 (例如 0.995 对于 0.5% 滑点)
  const minAmountOut = floatAmountOutQuote * slippageMultiplier;
  const amountOutMinBigInt = floatAmountOutQuote
    ? parseUnits(minAmountOut.toFixed(tokenOut.decimals), tokenOut.decimals)
    : BigInt(0);

  // --- 2. 授权检查 (Read Operation) ---
  const { data: currentAllowance = BigInt(0), refetch: refetchAllowance } = useReadContract({
    address: tokenIn.address,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: [address!, DEX_AGGREGATOR_ADDRESS],
    query: {
      // 只对 ERC-20 代币进行检查，原生 ETH 不需要
      enabled: Boolean(isConnected && tokenInSymbol !== 'ETH'),
      // 授权检查可以不那么频繁，主要在页面加载和交易后更新
      staleTime: 30_000,
    }
  });

  // 授权是否足够
  const isAllowanceSufficient = tokenInSymbol === 'ETH' || currentAllowance >= amountInBigInt;

  // --- 3. 授权执行 (Write Operation) ---
  const { data: approveSimulateData } = useSimulateContract({
    address: tokenIn.address,
    abi: ERC20_ABI,
    functionName: 'approve',
    args: [DEX_AGGREGATOR_ADDRESS, MAX_UINT256], // 常用：无限授权
    query: {
      enabled: Boolean(isConnected && !isAllowanceSufficient && tokenInSymbol !== 'ETH'),
    }
  });
  const { data: approveHash, writeContract: writeApprove } = useWriteContract();
  const { isLoading: isApproving, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({ hash: approveHash });

  // 成功授权后，重新获取授权余额
  useEffect(() => {
    if (isApproveSuccess) {
      refetchAllowance();
    }
  }, [isApproveSuccess, refetchAllowance]);

  // --- 4. 交易模拟 (Swap Simulation) ---
  const { data: simulationData, isLoading: isSimulating } = useSimulateContract({
    address: DEX_AGGREGATOR_ADDRESS,
    abi: DEX_AGGREGATOR_ABI,
    functionName: 'swapExactTokensForTokens',
    args: [
      amountInBigInt,
      amountOutMinBigInt,
      [tokenIn.address, tokenOut.address],
      address as `0x${string}`, // 正确设置接收者为用户钱包地址
      BigInt(Math.floor(Date.now() / 1000) + 1200),
    ],
    // 启用条件：有输入量，已连接，代币不同，并且授权足够（或为 ETH）
    query: {
      enabled: Boolean(
        floatAmountIn > 0 &&
        isConnected &&
        tokenInSymbol !== tokenOutSymbol &&
        isAllowanceSufficient
      ),
    }
  });

  // --- 5. 交易执行 (Swap Execution) ---
  const {
    data: swapHash,
    writeContract: writeSwap,
    isPending: isAwaitingConfirmation
  } = useWriteContract();
  const {
    isLoading: isAwaitingTransaction,
    isSuccess: isSwapSuccess
  } = useWaitForTransactionReceipt({
    hash: swapHash,
  });

  // --- 交易处理函数 ---
  const handleSwap = () => {
    if (simulationData?.request) {
      writeSwap(simulationData.request);
    }
  };

  const handleApprove = () => {
    if (approveSimulateData?.request) {
      writeApprove(approveSimulateData.request);
    }
  };

  // --- 状态与禁用逻辑 ---
  const isPending = isQuoteLoading || isSimulating || isAwaitingConfirmation || isAwaitingTransaction || isApproving;

  const canSwap = Boolean(
    floatAmountIn > 0 &&
    simulationData?.request &&
    !isPending &&
    !isSwapSuccess &&
    isAllowanceSufficient // 必须授权足够才能交换
  );

  const showApproveButton = !isAllowanceSufficient && !isApproving && !isPending && tokenInSymbol !== 'ETH' && floatAmountIn > 0;

  // 简化后的余额获取 Hook
  const tokenInBalance = useTokenBalance(tokenIn.address);

  const handleMax = () => {
    const balance = parseFloat(tokenInBalance || '0');
    if (tokenInSymbol === 'ETH') {
      if (balance > ETH_GAS_RESERVE) {
        // 减去 Gas 预留量，并保留 4 位小数显示
        setAmountIn((balance - ETH_GAS_RESERVE).toFixed(4).toString());
      } else {
        // 如果余额很少，仍然填入全部余额 (用户需要自行承担 Gas 不足的风险)
        setAmountIn(tokenInBalance);
      }
    } else {
      setAmountIn(tokenInBalance);
    }
  };

  if (!isConnected) {
    return (
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full border border-gray-100">
        <h2 className="text-3xl font-extrabold mb-6 text-center bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600">
          DEX Aggregator
        </h2>
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-indigo-50 to-purple-100 rounded-full flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <p className="text-gray-600 mb-6 font-medium">Please connect your wallet to start swapping tokens.</p>
          <div className="pt-4 border-t border-dashed border-gray-200">
            <span className="text-sm text-indigo-500 font-semibold">
              &uarr; Click the **Connect Wallet** button above &uarr;
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 主交换表单
  return (
    <div className="bg-white rounded-2xl shadow-xl p-8 w-full border border-gray-100 max-w-lg mx-auto">
      <h2 className="text-3xl font-extrabold mb-8 text-center bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600">
        DEX Aggregator
      </h2>
      
      {/* 1. 输入代币 (FROM) */}
      <div className="mb-6 bg-gray-50 p-4 rounded-xl border border-gray-100">
        <label className="flex justify-between items-center text-sm font-semibold text-gray-700 mb-2">
          <span>From</span>
          <span className="text-xs text-gray-500">
            Balance: <span className="font-bold text-indigo-600">{tokenInBalance || '0.0'}</span>
          </span>
        </label>

        <div className="flex gap-3">
          {/* 代币选择框 */}
          <select
            value={tokenInSymbol}
            onChange={(e) => {
              setTokenInSymbol(e.target.value);
              // 切换代币时清空 amountIn 以触发重新计算
              setAmountIn('');
            }}
            className="border border-gray-300 rounded-xl px-4 py-3 w-1/3 bg-white shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium appearance-none cursor-pointer"
          >
            {Object.keys(TOKEN_ADDRESSES).map(token => (
              <option key={token} value={token}>{token}</option>
            ))}
          </select>

          {/* 输入金额及 MAX 按钮 */}
          <div className="relative flex-1">
            <input
              type="number"
              value={amountIn}
              onChange={(e) => setAmountIn(e.target.value)}
              placeholder="0.0"
              className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-20 bg-white shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-lg font-mono"
            />
            <button
              onClick={handleMax}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs bg-indigo-500 hover:bg-indigo-600 text-white px-2 py-1 rounded-md font-bold transition-all shadow-md"
            >
              MAX
            </button>
          </div>
        </div>
      </div>

      {/* 箭头指示器 */}
      <div className="flex justify-center my-2">
        <div className="bg-white p-1.5 rounded-full shadow-lg border-4 border-gray-50 z-[1] text-indigo-500 transition-transform hover:scale-110">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
        </div>
      </div>

      {/* 2. 输出代币 (TO) - 使用真实的链上报价 */}
      <div className="mb-6 bg-gray-50 p-4 rounded-xl border border-gray-100">
        <label className="block text-sm font-semibold text-gray-700 mb-2">To (Quote)</label>
        <div className="flex gap-3">
          {/* 代币选择框 */}
          <select
            value={tokenOutSymbol}
            onChange={(e) => setTokenOutSymbol(e.target.value)}
            className="border border-gray-300 rounded-xl px-4 py-3 w-1/3 bg-white shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium appearance-none cursor-pointer"
          >
            {Object.keys(TOKEN_ADDRESSES).filter(token => token !== tokenInSymbol).map(token => (
              <option key={token} value={token}>{token}</option>
            ))}
          </select>

          {/* 输出金额 (只读) */}
          <div className="flex-1">
            <input
              type="text"
              value={
                isQuoteLoading && floatAmountIn > 0
                  ? 'Fetching quote...'
                  : floatAmountIn > 0 && amountOutQuote
                    ? amountOutQuote
                    : '0.0'
              }
              readOnly
              placeholder="0.0"
              className={`w-full border border-gray-300 rounded-xl px-4 py-3 shadow-inner text-lg font-mono
                            ${(isQuoteLoading && floatAmountIn > 0) ? 'bg-gray-100 text-gray-400 animate-pulse' : 'bg-gray-100 text-gray-800'}`
              }
            />
          </div>
        </div>
      </div>

      {/* 3. 滑点设置 (Slippage Settings) */}
      <div className="mb-8 bg-gray-50 p-4 rounded-xl border border-gray-100">
        <div className="flex justify-between items-center mb-3">
          <label className="text-sm font-semibold text-gray-700">Slippage Tolerance</label>
          <span className="text-xs text-gray-500">
            Current: {(slippageBps / 100).toFixed(2)}%
          </span>
        </div>

        {/* 预设滑点选项 */}
        <div className="flex gap-2 mb-3">
          {[
            { label: '0.1%', value: 10 },
            { label: '0.5%', value: 50 },
            { label: '1.0%', value: 100 },
            { label: '3.0%', value: 300 }
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSlippageBps(option.value)}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-all ${
                slippageBps === option.value
                  ? 'bg-indigo-500 text-white shadow-md'
                  : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* 自定义滑点输入 */}
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={(slippageBps / 100).toFixed(2)}
            onChange={(e) => {
              const value = parseFloat(e.target.value);
              if (!isNaN(value) && value >= 0 && value <= 100) {
                setSlippageBps(Math.round(value * 100));
              }
            }}
            min="0"
            max="100"
            step="0.01"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white shadow-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            placeholder="0.50"
          />
          <span className="text-sm text-gray-600 font-medium">%</span>
        </div>

        {/* 滑点说明 */}
        <p className="text-xs text-gray-500 mt-2">
          Your transaction will revert if the price changes unfavorably by more than this percentage.
        </p>

        {/* 最小接收量显示 */}
        {floatAmountOutQuote > 0 && (
          <div className="mt-3 pt-3 border-t border-gray-200">
            <div className="flex justify-between text-xs">
              <span className="text-gray-600">Minimum received:</span>
              <span className="font-medium text-gray-800">
                {minAmountOut.toFixed(6)} {tokenOutSymbol}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3. 授权/交换按钮逻辑 (核心改进部分) */}
      {showApproveButton ? (
        // --- 授权按钮：如果需要授权，则显示此按钮 ---
        <button
          onClick={handleApprove}
          disabled={!approveSimulateData?.request || isApproving}
          className={`w-full py-4 rounded-xl font-bold text-lg transition-all duration-300 shadow-xl ${!approveSimulateData?.request || isApproving
            ? 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-70 shadow-none'
            : 'bg-orange-500 hover:bg-orange-600 text-white shadow-orange-500/30'
            }`}
        >
          {isApproving ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Confirming Approval...
            </div>
          ) : (
            `Approve ${tokenInSymbol}`
          )}
        </button>
      ) : (
        // --- 交换按钮：如果授权足够或正在处理交易，则显示此按钮 ---
        <button
          onClick={handleSwap}
          disabled={!canSwap}
          className={`w-full py-4 rounded-xl font-bold text-lg transition-all duration-300 shadow-xl ${!canSwap
            ? 'bg-gray-300 text-gray-500 cursor-not-allowed opacity-70 shadow-none'
            : 'bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white shadow-blue-500/30 hover:shadow-indigo-500/50'
            }`}
        >
          {isAwaitingTransaction ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Processing Transaction...
            </div>
          ) : isSwapSuccess ? (
            <div className="flex items-center justify-center gap-3">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Swap Successful!
            </div>
          ) : isSimulating ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Validating Swap...
            </div>
          ) : isAwaitingConfirmation ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Confirm in Wallet...
            </div>
          ) : (
            'Swap Tokens'
          )}
        </button>
      )}

      {/* 4. 交易状态 */}
      {(swapHash || approveHash) && (
        <div className="mt-6 text-center p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
          <p className={`text-sm font-medium mb-2 ${isSwapSuccess ? 'text-green-600' : 'text-gray-600'}`}>
            {isSwapSuccess ? 'Swap Transaction Confirmed' :
              isApproveSuccess ? 'Approval Confirmed (Ready to Swap)' :
                isAwaitingTransaction || isApproving ? 'Transaction Processing...' : 'Transaction Sent'}
          </p>
          <a
            href={`https://etherscan.io/tx/${swapHash || approveHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold underline underline-offset-4 transition-colors"
          >
            View on Etherscan &rarr;
          </a>
        </div>
      )}

      {/* 5. 辅助信息 */}

      {/* 授权成功提示 */}
      {isApproveSuccess && !isApproving && (
        <p className="text-sm text-green-600 font-semibold text-center mt-4">
          Approval successful! You can now swap.
        </p>
      )}

      {/* 模拟失败提示（当授权已足够时） */}
      {Boolean(floatAmountIn > 0 && isAllowanceSufficient && !simulationData?.request && !isPending && !isSwapSuccess) && (
        <p className="text-sm text-red-600 font-semibold text-center mt-4 p-2 bg-red-50 rounded-lg border border-red-100">
          Error: The swap is expected to fail. (e.g. Insufficient liquidity or high slippage.)
        </p>
      )}
    </div>
  );
}
