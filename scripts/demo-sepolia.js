const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
require("dotenv").config({ quiet: true });

const ETHERSCAN_BASE = "https://sepolia.etherscan.io";

async function main() {
  const buyerKey = process.env.PRIVATE_KEY;
  const sellerKey = process.env.SELLER_PRIVATE_KEY;

  if (!buyerKey) {
    throw new Error("Missing PRIVATE_KEY in .env");
  }
  if (!sellerKey) {
    throw new Error("Missing SELLER_PRIVATE_KEY in .env");
  }

  const contractPath = path.join(
    __dirname,
    "..",
    "frontend",
    "src",
    "contract.json"
  );
  if (!fs.existsSync(contractPath)) {
    throw new Error(
      "frontend/src/contract.json not found. Deploy Escrow to Sepolia first."
    );
  }

  const { address, abi } = JSON.parse(fs.readFileSync(contractPath, "utf8"));
  const provider = hre.ethers.provider;
  const buyer = new hre.ethers.Wallet(buyerKey, provider);
  const seller = new hre.ethers.Wallet(sellerKey, provider);

  if (buyer.address.toLowerCase() === seller.address.toLowerCase()) {
    throw new Error("Buyer and seller accounts must be different addresses.");
  }

  // Save public demo addresses (never private keys) for frontend display labels
  const demoAccountsPath = path.join(
    __dirname,
    "..",
    "frontend",
    "src",
    "demoAccounts.json"
  );
  const demoAccounts = {
    [buyer.address]: "Nishitha (Buyer)",
    [seller.address]: "Pranita (Seller)",
  };
  fs.writeFileSync(
    demoAccountsPath,
    JSON.stringify(demoAccounts, null, 2) + "\n"
  );

  console.log(`Contract Address: ${address}`);
  console.log(`Contract Etherscan: ${ETHERSCAN_BASE}/address/${address}`);
  console.log(`Nishitha (Buyer): ${buyer.address}`);
  console.log(`Pranita (Seller): ${seller.address}`);

  const buyerEscrow = new hre.ethers.Contract(address, abi, buyer);
  const sellerEscrow = new hre.ethers.Contract(address, abi, seller);
  const amountWei = hre.ethers.parseEther("0.001");

  const results = [];

  // 1. createOrder
  const createTx = await buyerEscrow.createOrder(seller.address, amountWei);
  const createReceipt = await createTx.wait();

  let orderId = null;
  for (const log of createReceipt.logs) {
    try {
      const parsed = buyerEscrow.interface.parseLog(log);
      if (parsed && parsed.name === "OrderCreated") {
        orderId = parsed.args.id;
        break;
      }
    } catch {
      // Ignore unrelated logs
    }
  }
  if (orderId === null) {
    throw new Error("OrderCreated event not found in transaction receipt.");
  }

  console.log(
    `Nishitha (Buyer) creates order #${orderId.toString()} for Pranita (Seller)`
  );
  console.log(
    `createOrder | ${createTx.hash} | ${ETHERSCAN_BASE}/tx/${createTx.hash}`
  );
  results.push({
    step: "createOrder",
    hash: createTx.hash,
    link: `${ETHERSCAN_BASE}/tx/${createTx.hash}`,
  });

  // 2. depositPayment (0.001 ETH)
  const depositTx = await buyerEscrow.depositPayment(orderId, {
    value: amountWei,
  });
  await depositTx.wait();
  console.log(
    `Nishitha (Buyer) deposits 0.001 ETH for order #${orderId.toString()}`
  );
  console.log(
    `depositPayment | ${depositTx.hash} | ${ETHERSCAN_BASE}/tx/${depositTx.hash}`
  );
  results.push({
    step: "depositPayment",
    hash: depositTx.hash,
    link: `${ETHERSCAN_BASE}/tx/${depositTx.hash}`,
  });

  // 3. confirmDelivery
  const confirmTx = await buyerEscrow.confirmDelivery(orderId);
  await confirmTx.wait();
  console.log(
    `Nishitha (Buyer) confirms delivery for order #${orderId.toString()}`
  );
  console.log(
    `confirmDelivery | ${confirmTx.hash} | ${ETHERSCAN_BASE}/tx/${confirmTx.hash}`
  );
  results.push({
    step: "confirmDelivery",
    hash: confirmTx.hash,
    link: `${ETHERSCAN_BASE}/tx/${confirmTx.hash}`,
  });

  // 4. releasePayment (use seller if funded for gas, otherwise buyer)
  const sellerBalance = await provider.getBalance(seller.address);
  const sellerCallsRelease = sellerBalance >= hre.ethers.parseEther("0.001");
  const releaseCaller = sellerCallsRelease ? sellerEscrow : buyerEscrow;
  const releaseTx = await releaseCaller.releasePayment(orderId);
  await releaseTx.wait();
  console.log(
    sellerCallsRelease
      ? `Pranita (Seller) releases payment for order #${orderId.toString()}`
      : `Nishitha (Buyer) releases payment to Pranita (Seller) for order #${orderId.toString()}`
  );
  console.log(
    `releasePayment | ${releaseTx.hash} | ${ETHERSCAN_BASE}/tx/${releaseTx.hash}`
  );
  results.push({
    step: "releasePayment",
    hash: releaseTx.hash,
    link: `${ETHERSCAN_BASE}/tx/${releaseTx.hash}`,
  });

  console.log("\n| Function | Transaction Hash | Etherscan Link |");
  console.log("| --- | --- | --- |");
  for (const r of results) {
    console.log(`| \`${r.step}\` | \`${r.hash}\` | ${r.link} |`);
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
