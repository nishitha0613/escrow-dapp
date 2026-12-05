import demoAccounts from "../demoAccounts.json";

export const ORDER_STATES = [
  "Created",
  "Funded",
  "Delivered",
  "Completed",
  "Cancelled",
];

export const SEPOLIA_ETHERSCAN_TX = "https://sepolia.etherscan.io/tx/";

const ADDRESS_LABELS = Object.fromEntries(
  Object.entries(demoAccounts).map(([addr, label]) => [
    addr.toLowerCase(),
    label,
  ])
);

export function shortenAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function formatConnectedAccount(addr) {
  if (!addr) return "";
  const label = ADDRESS_LABELS[addr.toLowerCase()];
  if (label) {
    return `${label} ${shortenAddress(addr)}`;
  }
  return shortenAddress(addr);
}

export function formatParticipantName(addr) {
  if (!addr) return "";
  const label = ADDRESS_LABELS[addr.toLowerCase()];
  if (label) {
    return label;
  }
  return shortenAddress(addr);
}

export function getReadableError(err) {
  if (!err) return "An unknown error occurred.";
  if (err.code === "ACTION_REJECTED" || err.code === 4001) {
    return "Transaction rejected in MetaMask.";
  }
  if (err.code === "BAD_DATA") {
    return "Escrow contract not found on the selected network. Check that MetaMask is connected to the network where the contract is deployed.";
  }
  if (err.reason) return err.reason;
  if (err.shortMessage) return err.shortMessage;
  return err.message || String(err);
}

function getStoragePrefix(chainId, contractAddress) {
  return `escrow_release_tx:${chainId || "unknown"}:${(
    contractAddress || ""
  ).toLowerCase()}:`;
}

export function saveReleaseTxHash(chainId, contractAddress, orderId, txHash) {
  if (!txHash) return;
  try {
    localStorage.setItem(
      `${getStoragePrefix(chainId, contractAddress)}${orderId}`,
      txHash
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadStoredReleaseTxHashes(chainId, contractAddress) {
  const prefix = getStoragePrefix(chainId, contractAddress);
  const map = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        const orderId = key.slice(prefix.length);
        const hash = localStorage.getItem(key);
        if (orderId && hash) {
          map[orderId] = hash;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return map;
}
