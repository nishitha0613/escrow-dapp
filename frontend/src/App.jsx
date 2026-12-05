import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes } from "react-router-dom";
import { ethers } from "ethers";
import contractData from "./contract.json";
import {
  CheckIcon,
  EscrowIllustration,
  EthereumDiamondIcon,
} from "./components/Icons.jsx";
import {
  ORDER_STATES,
  SEPOLIA_ETHERSCAN_TX,
  formatConnectedAccount,
  formatParticipantName,
  getReadableError,
  loadStoredReleaseTxHashes,
  saveReleaseTxHash,
} from "./utils/eth.js";

function StatusBadge({ stateIndex }) {
  const label = ORDER_STATES[stateIndex] || "Unknown";
  const slug = label.toLowerCase();
  const showCheck = stateIndex === 2 || stateIndex === 3;

  return (
    <span className={`status-badge status-${slug}`}>
      {showCheck && <CheckIcon size={13} />}
      <span>{label}</span>
    </span>
  );
}

function CreateOrderPage({
  account,
  getWriteContract,
  onOrderCreated,
}) {
  const [sellerAddress, setSellerAddress] = useState("");
  const [ethAmount, setEthAmount] = useState("");
  const [loadingMessage, setLoadingMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [txResult, setTxResult] = useState(null);

  const isLoading = Boolean(loadingMessage);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setTxResult(null);

    if (!account) {
      setErrorMessage("Please connect your MetaMask wallet first.");
      return;
    }

    const trimmedSeller = sellerAddress.trim();
    if (!ethers.isAddress(trimmedSeller)) {
      setErrorMessage("Please enter a valid Ethereum seller address.");
      return;
    }

    if (trimmedSeller.toLowerCase() === account.toLowerCase()) {
      setErrorMessage("Seller address cannot be the same as the buyer.");
      return;
    }

    let amountWei;
    try {
      amountWei = ethers.parseEther(ethAmount.trim());
      if (amountWei <= 0n) {
        setErrorMessage("Amount must be greater than 0 ETH.");
        return;
      }
    } catch {
      setErrorMessage("Please enter a valid ETH amount.");
      return;
    }

    setLoadingMessage("Waiting for MetaMask signature...");
    try {
      const contract = await getWriteContract();
      const tx = await contract.createOrder(trimmedSeller, amountWei);
      setLoadingMessage("Confirming transaction on-chain...");
      const receipt = await tx.wait();

      let createdOrderId = null;
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name === "OrderCreated") {
            createdOrderId = parsed.args.id.toString();
            break;
          }
        } catch {
          // Ignore logs that do not match this ABI
        }
      }

      setTxResult({ hash: tx.hash, orderId: createdOrderId });
      setSellerAddress("");
      setEthAmount("");
      if (onOrderCreated) onOrderCreated();
    } catch (err) {
      setErrorMessage(getReadableError(err));
    } finally {
      setLoadingMessage("");
    }
  };

  return (
    <section className="create-layout">
      <div className="create-card-col">
        <div className="card create-card">
          <h1 className="card-title">Create Order</h1>
          <p className="card-subtitle">
            Lock ETH safely in the smart contract until delivery is confirmed.
          </p>

          <form onSubmit={handleSubmit} className="form">
            <label className="field">
              <span>Seller Address</span>
              <input
                type="text"
                placeholder="Seller address (Pranita)"
                value={sellerAddress}
                onChange={(e) => setSellerAddress(e.target.value)}
                disabled={isLoading}
                required
              />
            </label>

            <label className="field">
              <span>Amount (ETH)</span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.001"
                value={ethAmount}
                onChange={(e) => setEthAmount(e.target.value)}
                disabled={isLoading}
                required
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={isLoading || !account}
            >
              {isLoading ? "Processing..." : "Create Order"}
            </button>

            {!account && (
              <p className="helper-note">
                Connect your MetaMask wallet using the top-right button to
                create an order.
              </p>
            )}
          </form>

          {loadingMessage && (
            <div className="alert alert-loading" role="status">
              <span className="spinner" aria-hidden="true" />
              <span>{loadingMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="alert alert-error" role="alert">
              <strong>Error:</strong> {errorMessage}
            </div>
          )}

          {txResult && (
            <div className="alert alert-success" role="status">
              <div className="alert-success-body">
                <strong>
                  {txResult.orderId
                    ? `Order #${txResult.orderId} created!`
                    : "Order created!"}
                </strong>
                <div className="tx-row">
                  <span>Tx Hash:</span>{" "}
                  <code className="tx-hash">{txResult.hash}</code>
                </div>
                <Link to="/my-orders" className="inline-link">
                  Go to My Orders →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="hero-illustration-col">
        <EscrowIllustration />
      </div>
    </section>
  );
}

function MyOrdersPage({
  account,
  chainId,
  refreshToken,
  getReadContract,
  getWriteContract,
}) {
  const [orders, setOrders] = useState([]);
  const [releaseTxHashes, setReleaseTxHashes] = useState({});
  const [isFetching, setIsFetching] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [actionLoadingText, setActionLoadingText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastTx, setLastTx] = useState(null);

  const loadOrders = useCallback(async () => {
    if (!window.ethereum) {
      setErrorMessage(
        "MetaMask not detected. Please install MetaMask to view on-chain orders."
      );
      setOrders([]);
      return;
    }

    setIsFetching(true);
    setErrorMessage("");

    try {
      const contract = getReadContract();
      const fetched = [];
      let nextId = 1n;

      // Read real on-chain orders sequentially starting from Order #1
      while (true) {
        const result = await contract.orders(nextId);
        if (result.buyer === ethers.ZeroAddress) {
          break;
        }
        fetched.push({
          id: result.id.toString(),
          buyer: ethers.getAddress(result.buyer),
          seller: ethers.getAddress(result.seller),
          amountWei: result.amount,
          amountEth: ethers.formatEther(result.amount),
          state: Number(result.state),
        });
        nextId += 1n;
      }

      setOrders(fetched);

      // Load real releasePayment tx hashes from localStorage + on-chain PaymentReleased logs
      const storedHashes = loadStoredReleaseTxHashes(
        chainId,
        contractData.address
      );
      const mergedHashes = { ...storedHashes };

      const hasCompleted = fetched.some((o) => o.state === 3);
      if (hasCompleted) {
        try {
          let logs = [];
          try {
            logs = await contract.queryFilter(
              contract.filters.PaymentReleased()
            );
          } catch {
            // Fallback for public RPCs with max block range limits
            const provider = contract.runner;
            const latest = await provider.getBlockNumber();
            const fromBlock = Math.max(0, latest - 49000);
            logs = await contract.queryFilter(
              contract.filters.PaymentReleased(),
              fromBlock,
              latest
            );
          }

          for (const log of logs) {
            const releasedId = log.args?.id?.toString();
            if (releasedId && log.transactionHash) {
              mergedHashes[releasedId] = log.transactionHash;
              saveReleaseTxHash(
                chainId,
                contractData.address,
                releasedId,
                log.transactionHash
              );
            }
          }
        } catch {
          // If log query fails on the current RPC, keep any locally stored real hashes
        }
      }

      setReleaseTxHashes(mergedHashes);
    } catch (err) {
      setOrders([]);
      setErrorMessage(getReadableError(err));
    } finally {
      setIsFetching(false);
    }
  }, [chainId, getReadContract]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refreshToken]);

  const executeAction = async (order, actionLabel, txFn, isRelease = false) => {
    if (!account) {
      setErrorMessage("Please connect your MetaMask wallet first.");
      return;
    }

    setErrorMessage("");
    setActionLoadingId(order.id);
    setActionLoadingText(`Waiting for MetaMask signature (${actionLabel})...`);

    try {
      const contract = await getWriteContract();
      const tx = await txFn(contract);
      setActionLoadingText(`Confirming ${actionLabel.toLowerCase()}...`);
      await tx.wait();

      if (isRelease) {
        saveReleaseTxHash(chainId, contractData.address, order.id, tx.hash);
        setReleaseTxHashes((prev) => ({ ...prev, [order.id]: tx.hash }));
      }

      setLastTx({
        orderId: order.id,
        action: actionLabel,
        hash: tx.hash,
      });

      await loadOrders();
    } catch (err) {
      setErrorMessage(getReadableError(err));
    } finally {
      setActionLoadingId(null);
      setActionLoadingText("");
    }
  };

  return (
    <section className="orders-section">
      <div className="section-header">
        <div>
          <h1 className="page-heading">My Orders</h1>
          <p className="page-subheading">
            Live escrow orders read directly from the smart contract.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={loadOrders}
          disabled={isFetching || Boolean(actionLoadingId)}
        >
          {isFetching ? "Refreshing..." : "Refresh Orders"}
        </button>
      </div>

      {(isFetching || actionLoadingText) && (
        <div className="alert alert-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>{actionLoadingText || "Loading orders from blockchain..."}</span>
        </div>
      )}

      {errorMessage && (
        <div className="alert alert-error" role="alert">
          <strong>Error:</strong> {errorMessage}
        </div>
      )}

      {lastTx && (
        <div className="alert alert-success" role="status">
          <div className="alert-success-body">
            <strong>
              Order #{lastTx.orderId} — {lastTx.action} confirmed
            </strong>
            <div className="tx-row">
              <span>Tx Hash:</span>{" "}
              <code className="tx-hash">{lastTx.hash}</code>
            </div>
          </div>
        </div>
      )}

      {!isFetching && orders.length === 0 && !errorMessage ? (
        <div className="card empty-card">
          <p>No escrow orders found on-chain yet.</p>
          <Link to="/create-order" className="btn btn-primary">
            Create Your First Order
          </Link>
        </div>
      ) : (
        <div className="orders-grid">
          {orders.map((order) => {
            const isBuyer =
              Boolean(account) &&
              account.toLowerCase() === order.buyer.toLowerCase();
            const isSeller =
              Boolean(account) &&
              account.toLowerCase() === order.seller.toLowerCase();
            const isParty = isBuyer || isSeller;
            const isBusy = Boolean(actionLoadingId) || isFetching;

            const isPaid =
              order.state === 1 || order.state === 2 || order.state === 3;
            const releaseTxHash = releaseTxHashes[order.id];

            return (
              <article key={order.id} className="card order-card">
                <div className="order-card-header">
                  <h2 className="order-id">Order #{order.id}</h2>
                  <StatusBadge stateIndex={order.state} />
                </div>

                <div className="order-meta">
                  <p className="order-line" title={order.seller}>
                    <span className="meta-label">Seller:</span>{" "}
                    <span className="meta-value">
                      {formatParticipantName(order.seller)}
                    </span>
                  </p>
                  <p className="order-line" title={order.buyer}>
                    <span className="meta-label">Buyer:</span>{" "}
                    <span className="meta-value">
                      {formatParticipantName(order.buyer)}
                    </span>
                  </p>
                  <p className="order-line">
                    <span className="meta-label">Amount:</span>{" "}
                    <span className="meta-value">
                      {order.amountEth} ETH | Paid: {isPaid ? "Yes" : "No"}
                    </span>
                  </p>
                  {order.state === 3 && (
                    <p className="order-line seller-paid-line">
                      <span className="meta-label">Seller Paid:</span>{" "}
                      <span className="meta-value">
                        {order.amountEth} ETH
                      </span>
                    </p>
                  )}
                </div>

                <div className="order-card-footer">
                  {order.state === 0 && (
                    <div className="created-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={isBusy || !isBuyer}
                        title={
                          !isBuyer
                            ? "Only the buyer can deposit payment"
                            : undefined
                        }
                        onClick={() =>
                          executeAction(order, "Deposit Payment", (c) =>
                            c.depositPayment(BigInt(order.id), {
                              value: order.amountWei,
                            })
                          )
                        }
                      >
                        {actionLoadingId === order.id
                          ? "Processing..."
                          : "Deposit Payment"}
                      </button>

                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        disabled={isBusy || !isBuyer}
                        title={
                          !isBuyer
                            ? "Only the buyer can cancel this order"
                            : undefined
                        }
                        onClick={() =>
                          executeAction(order, "Cancel Order", (c) =>
                            c.cancelOrder(BigInt(order.id))
                          )
                        }
                      >
                        Cancel Order
                      </button>
                    </div>
                  )}

                  {order.state === 1 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isBusy || !isBuyer}
                      title={
                        !isBuyer
                          ? "Only the buyer can confirm delivery"
                          : undefined
                      }
                      onClick={() =>
                        executeAction(order, "Confirm Delivery", (c) =>
                          c.confirmDelivery(BigInt(order.id))
                        )
                      }
                    >
                      {actionLoadingId === order.id
                        ? "Processing..."
                        : "Confirm Delivery"}
                    </button>
                  )}

                  {order.state === 2 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isBusy || !isParty}
                      title={
                        !isParty
                          ? "Only the buyer or seller can release payment"
                          : undefined
                      }
                      onClick={() =>
                        executeAction(
                          order,
                          "Release Payment",
                          (c) => c.releasePayment(BigInt(order.id)),
                          true
                        )
                      }
                    >
                      {actionLoadingId === order.id
                        ? "Processing..."
                        : "Release Payment"}
                    </button>
                  )}

                  {order.state === 3 &&
                    (releaseTxHash ? (
                      <a
                        href={`${SEPOLIA_ETHERSCAN_TX}${releaseTxHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-link"
                      >
                        View Transaction
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled
                        title="Release transaction hash not found in recent logs"
                      >
                        View Transaction
                      </button>
                    ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState(null);
  const [walletError, setWalletError] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  const getProvider = useCallback(() => {
    if (!window.ethereum) {
      throw new Error(
        "MetaMask not detected. Please install the MetaMask extension."
      );
    }
    return new ethers.BrowserProvider(window.ethereum);
  }, []);

  const getReadContract = useCallback(() => {
    const provider = getProvider();
    return new ethers.Contract(contractData.address, contractData.abi, provider);
  }, [getProvider]);

  const getWriteContract = useCallback(async () => {
    const provider = getProvider();
    const signer = await provider.getSigner();
    return new ethers.Contract(contractData.address, contractData.abi, signer);
  }, [getProvider]);

  const syncWallet = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_accounts", []);
      const network = await provider.getNetwork();
      setChainId(Number(network.chainId));
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
    } catch {
      // Ignore silent initial check failures
    }
  }, []);

  useEffect(() => {
    syncWallet();
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
      setWalletError("");
    };

    const handleChainChanged = (hexChainId) => {
      setChainId(parseInt(hexChainId, 16));
      setWalletError("");
      setRefreshToken((n) => n + 1);
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [syncWallet]);

  const connectWallet = async () => {
    setWalletError("");
    setIsConnecting(true);
    try {
      const provider = getProvider();
      const accounts = await provider.send("eth_requestAccounts", []);
      const network = await provider.getNetwork();
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
      setChainId(Number(network.chainId));
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setWalletError(getReadableError(err));
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/create-order" className="brand">
            <EthereumDiamondIcon size={26} />
            <span>Escrow DApp</span>
          </Link>

          <nav className="nav-right" aria-label="Main navigation">
            <NavLink
              to="/create-order"
              className={({ isActive }) =>
                `nav-link${isActive ? " nav-link-active" : ""}`
              }
            >
              Create Order
            </NavLink>
            <NavLink
              to="/my-orders"
              className={({ isActive }) =>
                `nav-link${isActive ? " nav-link-active" : ""}`
              }
            >
              My Orders
            </NavLink>

            <button
              type="button"
              className={`btn btn-wallet${account ? " btn-wallet-connected" : ""}`}
              onClick={connectWallet}
              disabled={isConnecting}
              title={account || "Connect MetaMask Wallet"}
            >
              {account && <span className="status-dot" aria-hidden="true" />}
              <span>
                {isConnecting
                  ? "Connecting..."
                  : account
                  ? formatConnectedAccount(account)
                  : "Connect Wallet"}
              </span>
            </button>
          </nav>
        </div>
      </header>

      <main className="main-container">
        {walletError && (
          <div className="alert alert-error global-alert" role="alert">
            <strong>Wallet Error:</strong> {walletError}
          </div>
        )}

        <Routes>
          <Route path="/" element={<Navigate to="/create-order" replace />} />
          <Route
            path="/create-order"
            element={
              <CreateOrderPage
                account={account}
                getWriteContract={getWriteContract}
                onOrderCreated={() => setRefreshToken((n) => n + 1)}
              />
            }
          />
          <Route
            path="/my-orders"
            element={
              <MyOrdersPage
                account={account}
                chainId={chainId}
                refreshToken={refreshToken}
                getReadContract={getReadContract}
                getWriteContract={getWriteContract}
              />
            }
          />
          <Route path="*" element={<Navigate to="/create-order" replace />} />
        </Routes>
      </main>
    </div>
  );
}
