import { useAccount, useReadContract } from 'wagmi';
import { useMemo } from 'react';
import { formatUnits, parseAbi } from 'viem';

// 假设我们只需要 balanceOf 函数来获取代币余额
const ERC20_ABI = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
]);

/**
 * 自定义 Hook，用于获取指定 ERC-20 代币的余额。
 * @param tokenAddress 要查询的 ERC-20 代币地址。如果为 undefined 或 '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE' 则查询 ETH 余额。
 * @returns 格式化后的余额字符串，默认 '0'。
 */
export function useTokenBalance(tokenAddress?: `0x${string}`) {
  const { address } = useAccount();

  // 1. 检查是否为原生 ETH (通常用 0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE 表示)
  const isEth = !tokenAddress || tokenAddress === '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';

  // --- 获取代币的 Decimals ---
  // V2 替代方案：需要单独读取 decimals，或者依赖 useBalance for ETH
  const { data: decimalsData } = useReadContract({
    // 只有在查询 ERC20 代币时才启用此 hook
    query: { enabled: !isEth && !!tokenAddress && !!address },
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'decimals',
    // V2 推荐使用 watch: true 或 refetchInterval 来实现实时性，但 V2 默认是智能监听的
  });
  
  // 确定要使用的 decimals，ETH 默认为 18
  const decimals = isEth ? 18 : decimalsData ?? 18;

  // --- 获取代币或 ETH 的 Balance ---
  // V2 没有一个单独的 useBalance hook 像 V1 那样同时处理 ETH 和 Token。
  // 对于 Token，我们使用 useReadContract。
  const { data: tokenBalanceData, isLoading: isLoadingToken } = useReadContract({
    // 只有在查询 ERC20 代币时才启用
    query: { enabled: !isEth && !!tokenAddress && !!address },
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [address!],
  });

  // 对于 ETH，我们必须使用 useBalance (它是 V2 中处理原生币的专用 hook)
  const { data: ethBalanceData, isLoading: isLoadingEth } = useReadContract({
    query: { enabled: isEth && !!address },
    functionName: 'getBalance',
    args: [address!],
  });

  // V2: 将结果格式化并返回
  const balance = useMemo(() => {
    // 优先处理 ETH 余额
    if (isEth) {
      if (ethBalanceData) {
        // V2 的 getBalance 返回的是 BigInt，需要手动格式化
        return formatUnits(ethBalanceData, 18);
      }
    } 
    // 处理 Token 余额
    else {
      if (tokenBalanceData) {
        // V2 的 useReadContract 返回的是 BigInt，需要手动格式化
        return formatUnits(tokenBalanceData as bigint, decimals);
      }
    }
    
    return '0';
  }, [isEth, ethBalanceData, tokenBalanceData, decimals]);

  // 尽管 V2 的 hooks 有各自的 loading 状态，但这里我们只返回格式化后的余额字符串
  return balance;
}