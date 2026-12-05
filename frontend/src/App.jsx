import { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import contractData from "./contract.json";
import demoAccounts from "./demoAccounts.json";

const ADDRESS_LABELS = Object.fromEntries(
  Object.entries(demoAccounts).map(([addr, label]) => [
    addr.toLowerCase(),
    label,
  ])
);

const ORDER_STATES = [
  "Created",
  "Funded",
  "Delivered",
  "Completed",
  "Cancelled",
];

function shortenAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatAddressWithLabel(addr) {
  if (!addr) return "";
  const label = ADDRESS_LABELS[addr.toLowerCase()];
  if (label) {
    return `${label} ${shortenAddress(addr)}`;
  }
  return addr;
}

function getReadableError(err) {
  if (!err) return "An unknown error occurred.";
  if (err.code === "ACTION_REJECTED" || err.code === 4001) {
    return "Transaction rejected in MetaMask.";
  }
  if (err.code === "BAD_DATA") {
    return "Contract not found on the selected network. Make sure MetaMask is connected to Hardhat Local (Chain ID 31337) or the network where Escrow is deployed.";
  }
  if (err.reason) return err.reason;
  if (err.shortMessage) return err.shortMessage;
  return err.message || String(err);
}

export default function App() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState(null);

  // Create order form state
  const [sellerAddress, setSellerAddress] = useState("");
  const [ethAmount, setEthAmount] = useState("");

  // Order lookup state
  const [lookupId, setLookupId] = useState("");
  const [order, setOrder] = useState(null);

  // Status feedback state
  const [loadingMessage, setLoadingMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastTx, setLastTx] = useState(null);

  const isLoading = Boolean(loadingMessage);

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

  const syncWalletState = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_accounts", []);
      const network = await provider.getNetwork();
      setChainId(Number(network.chainId));
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
    } catch {
      // Ignore silent check failures on initial load
    }
  }, []);

  useEffect(() => {
    syncWalletState();

    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
      setErrorMessage("");
    };

    const handleChainChanged = (hexChainId) => {
      setChainId(parseInt(hexChainId, 16));
      setOrder(null);
      setErrorMessage("");
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);

    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, [syncWalletState]);

  const connectWallet = async () => {
    setErrorMessage("");
    setLoadingMessage("Connecting to MetaMask...");
    try {
      const provider = getProvider();
      const accounts = await provider.send("eth_requestAccounts", []);
      const network = await provider.getNetwork();
      setAccount(accounts[0] ? ethers.getAddress(accounts[0]) : "");
      setChainId(Number(network.chainId));
    } catch (err) {
      setErrorMessage(getReadableError(err));
    } finally {
      setLoadingMessage("");
    }
  };

  const fetchOrder = useCallback(
    async (idValue) => {
      const trimmed = String(idValue ?? "").trim();
      if (!/^\d+$/.test(trimmed) || BigInt(trimmed) === 0n) {
        setErrorMessage("Please enter a valid positive numeric order ID.");
        return;
      }

      setErrorMessage("");
      setLoadingMessage(`Loading order #${trimmed}...`);
      try {
        const contract = getReadContract();
        const result = await contract.orders(BigInt(trimmed));

        if (result.buyer === ethers.ZeroAddress) {
          setOrder(null);
          setErrorMessage(`Order #${trimmed} not found.`);
          return;
        }

        setOrder({
          id: result.id.toString(),
          buyer: ethers.getAddress(result.buyer),
          seller: ethers.getAddress(result.seller),
          amountWei: result.amount,
          amountEth: ethers.formatEther(result.amount),
          state: Number(result.state),
        });
      } catch (err) {
        setOrder(null);
        setErrorMessage(getReadableError(err));
      } finally {
        setLoadingMessage("");
      }
    },
    [getReadContract]
  );

  const handleLookupSubmit = async (e) => {
    e.preventDefault();
    await fetchOrder(lookupId);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (!account) {
      setErrorMessage("Please connect your wallet first.");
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

    setLoadingMessage("Waiting for signature to create order...");
    try {
      const contract = await getWriteContract();
      const tx = await contract.createOrder(trimmedSeller, amountWei);
      setLastTx({ action: "Create Order", hash: tx.hash });
      setLoadingMessage("Confirming order creation transaction...");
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
          // Ignore logs that do not match this contract ABI
        }
      }

      setSellerAddress("");
      setEthAmount("");

      if (createdOrderId) {
        setLookupId(createdOrderId);
        await fetchOrder(createdOrderId);
      }
    } catch (err) {
      setErrorMessage(getReadableError(err));
    } finally {
      setLoadingMessage("");
    }
  };

  const runOrderAction = async (actionLabel, txBuilder) => {
    if (!account || !order) return;
    setErrorMessage("");
    setLoadingMessage(`Waiting for signature: ${actionLabel}...`);

    try {
      const contract = await getWriteContract();
      const tx = await txBuilder(contract);
      setLastTx({ action: actionLabel, hash: tx.hash });
      setLoadingMessage(`Confirming ${actionLabel.toLowerCase()}...`);
      await tx.wait();
      await fetchOrder(order.id);
    } catch (err) {
      setErrorMessage(getReadableError(err));
    } finally {
      setLoadingMessage("");
    }
  };

  const isBuyer =
    Boolean(account && order) &&
    account.toLowerCase() === order.buyer.toLowerCase();
  const isSeller =
    Boolean(account && order) &&
    account.toLowerCase() === order.seller.toLowerCase();
  const isParty = isBuyer || isSeller;

  const canDeposit = Boolean(order) && !isLoading && isBuyer && order.state === 0;
  const canConfirmDelivery =
    Boolean(order) && !isLoading && isBuyer && order.state === 1;
  const canReleasePayment =
    Boolean(order) && !isLoading && isParty && order.state === 2;
  const canCancel = Boolean(order) && !isLoading && isBuyer && order.state === 0;

  const networkLabel =
    chainId === 31337
      ? "Hardhat Local (31337)"
      : chainId === 11155111
      ? "Sepolia (11155111)"
      : chainId
      ? `Chain ID ${chainId}`
      : "";

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>Escrow DApp</h1>
          <p className="subtitle">
            Contract: <code>{shortenAddress(contractData.address)}</code>
          </p>
        </div>

        <div className="wallet-area">
          {account ? (
            <div className="wallet-info">
              <span className="pill pill-connected" title={account}>
                {formatAddressWithLabel(account)}
              </span>
              {networkLabel && (
                <span className="network-label">{networkLabel}</span>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={connectWallet}
              disabled={isLoading}
            >
              Connect Wallet
            </button>
          )}
        </div>
      </header>

      {chainId && chainId !== 31337 && chainId !== 11155111 && (
        <div className="banner banner-warn">
          Connected to Chain ID {chainId}. Switch MetaMask to Hardhat Local
          (31337) to interact with your local deployment.
        </div>
      )}

      {loadingMessage && (
        <div className="banner banner-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>{loadingMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="banner banner-error" role="alert">
          <strong>Error:</strong> {errorMessage}
        </div>
      )}

      {lastTx && (
        <div className="banner banner-success">
          <div>
            <strong>{lastTx.action} tx hash:</strong>{" "}
            <code className="tx-hash">{lastTx.hash}</code>
          </div>
        </div>
      )}

      <main className="grid">
        <section className="card">
          <h2>Create Order</h2>
          <form onSubmit={handleCreateOrder} className="form">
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
                placeholder="1.0"
                value={ethAmount}
                onChange={(e) => setEthAmount(e.target.value)}
                disabled={isLoading}
                required
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={!account || isLoading}
            >
              Create Order
            </button>
          </form>
        </section>

        <section className="card">
          <h2>Order Lookup</h2>
          <form onSubmit={handleLookupSubmit} className="lookup-form">
            <input
              type="number"
              min="1"
              step="1"
              placeholder="Enter Order ID (e.g. 1)"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              disabled={isLoading}
              required
            />
            <button
              type="submit"
              className="btn btn-secondary"
              disabled={isLoading}
            >
              Lookup
            </button>
          </form>

          {order ? (
            <div className="order-details">
              <div className="order-header">
                <h3>Order #{order.id}</h3>
                <span
                  className={`state-badge state-${ORDER_STATES[
                    order.state
                  ].toLowerCase()}`}
                >
                  {ORDER_STATES[order.state]}
                </span>
              </div>

              <dl className="details-list">
                <div>
                  <dt>Buyer</dt>
                  <dd>
                    <code title={order.buyer}>
                      {formatAddressWithLabel(order.buyer)}
                    </code>
                    {isBuyer && <span className="you-tag">You</span>}
                  </dd>
                </div>
                <div>
                  <dt>Seller</dt>
                  <dd>
                    <code title={order.seller}>
                      {formatAddressWithLabel(order.seller)}
                    </code>
                    {isSeller && <span className="you-tag">You</span>}
                  </dd>
                </div>
                <div>
                  <dt>Amount</dt>
                  <dd>{order.amountEth} ETH</dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd>{ORDER_STATES[order.state]}</dd>
                </div>
              </dl>

              <div className="actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canDeposit}
                  onClick={() =>
                    runOrderAction("Deposit Payment", (c) =>
                      c.depositPayment(BigInt(order.id), {
                        value: order.amountWei,
                      })
                    )
                  }
                >
                  Deposit Payment
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canConfirmDelivery}
                  onClick={() =>
                    runOrderAction("Confirm Delivery", (c) =>
                      c.confirmDelivery(BigInt(order.id))
                    )
                  }
                >
                  Confirm Delivery
                </button>

                <button
                  type="button"
                  className="btn btn-success"
                  disabled={!canReleasePayment}
                  onClick={() =>
                    runOrderAction("Release Payment", (c) =>
                      c.releasePayment(BigInt(order.id))
                    )
                  }
                >
                  Release Payment
                </button>

                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={!canCancel}
                  onClick={() =>
                    runOrderAction("Cancel Order", (c) =>
                      c.cancelOrder(BigInt(order.id))
                    )
                  }
                >
                  Cancel Order
                </button>
              </div>
            </div>
          ) : (
            <p className="empty-hint">
              Create a new order or enter an order ID above to inspect and
              manage it.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
