# Escrow DApp

A full-stack Ethereum escrow decentralized application built with **Hardhat**, **Solidity (`^0.8.20`)**, **ethers.js v6**, **React (Vite)**, and **MetaMask**.

A buyer can create an escrow order for a seller, fund it with ETH, confirm delivery, and release payment to the seller—or cancel the order before it is funded.

---

## Overview

`Escrow.sol` manages trustless ETH escrow orders through a strict state machine:

```text
Created ──► Funded ──► Delivered ──► Completed
   │
   └──► Cancelled
```

| Action | Allowed Caller | Required State | Next State |
| --- | --- | --- | --- |
| `createOrder(seller, amount)` | Any buyer (`seller != 0`, `seller != buyer`, `amount > 0`) | — | `Created` |
| `depositPayment(id)` | Buyer (`msg.value == amount`) | `Created` | `Funded` |
| `confirmDelivery(id)` | Buyer | `Funded` | `Delivered` |
| `releasePayment(id)` | Buyer or Seller | `Delivered` | `Completed` |
| `cancelOrder(id)` | Buyer | `Created` | `Cancelled` |

---

## Architecture

1. **Smart Contract (`contracts/Escrow.sol`)**
   - Stores orders in `mapping(uint256 => Order) public orders` with monotonically increasing IDs starting at `1`.
   - Emits an indexed event at every lifecycle transition (`OrderCreated`, `PaymentDeposited`, `DeliveryConfirmed`, `PaymentReleased`, `OrderCancelled`).
   - Follows the **Checks-Effects-Interactions** pattern in `releasePayment`: marks `order.state = State.Completed` and emits `PaymentReleased` **before** transferring ETH via low-level `.call{value: order.amount}("")` to prevent reentrancy.

2. **Deployment & ABI Bridge (`scripts/deploy.js` → `frontend/src/contract.json`)**
   - Deploys `Escrow` to the target network (local Hardhat node or Sepolia).
   - Automatically exports `{ address, abi }` to `frontend/src/contract.json` so the React frontend always targets the latest deployment without manual copying.

3. **Frontend (`frontend/`)**
   - Single-page React + Vite app using `ethers.BrowserProvider` connected to MetaMask (`window.ethereum`).
   - Dynamically enables or disables **Deposit Payment**, **Confirm Delivery**, **Release Payment**, and **Cancel Order** based on the connected wallet account and the on-chain order state.
   - Reacts live to MetaMask `accountsChanged` and `chainChanged` events and surfaces loading states, transaction hashes, and readable revert errors.

---

## Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended) and `npm`
- [MetaMask](https://metamask.io/) browser extension

### Install Dependencies

From the project root (`escrow-dapp`):

```bash
# Install Hardhat & smart contract dependencies
npm install

# Install React (Vite) frontend dependencies
npm install --prefix frontend
```

### Environment Variables (for Sepolia)

Copy `.env.example` to `.env` if you plan to deploy to Sepolia:

```bash
cp .env.example .env
```

Fill in your values in `.env` (never commit `.env`):

```dotenv
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY
PRIVATE_KEY=0xYOUR_WALLET_PRIVATE_KEY
SELLER_PRIVATE_KEY=0xYOUR_SELLER_PRIVATE_KEY
ETHERSCAN_API_KEY=YOUR_ETHERSCAN_API_KEY
```

---

## Running Tests

Run the Hardhat + Chai test suite:

```bash
npx hardhat test
```

The suite in `test/Escrow.js` covers:
- Full happy path (create → deposit → confirm delivery → release payment)
- Seller-initiated payment release after delivery
- Wrong deposit amount rejection (`"Incorrect amount"`)
- Seller attempting `confirmDelivery` (`"Only buyer"`)
- Releasing payment before delivery (`"Invalid order state"`)
- Double release protection (`"Invalid order state"`)
- Non-party attempting `releasePayment` (`"Not a party"`)
- Cancelling an unfunded order and rejecting cancellation of a funded order
- Invalid seller address / zero amount validation

### Test Results

```text
  Escrow
    Order Creation
      ✔ should reject invalid seller or zero amount
    Happy Path
      ✔ should complete full happy path: create -> deposit -> confirm delivery -> release payment
      ✔ should also allow seller to release payment after delivery
    Deposit Payment Validations
      ✔ should revert on wrong deposit amount
    Delivery Confirmation Validations
      ✔ should revert when seller calls confirmDelivery
    Payment Release Validations
      ✔ should revert on release before delivery
      ✔ should revert on double release
      ✔ should revert when non-party calls releasePayment
    Order Cancellation
      ✔ should allow buyer to cancel an unfunded order
      ✔ should revert when cancelling a funded order or when non-buyer cancels

  10 passing (273ms)
```

---

## Deploying

### 1. Deploy Locally (Hardhat Node)

Start a local Ethereum JSON-RPC node in one terminal:

```bash
npx hardhat node
```

In a second terminal, deploy `Escrow` to `localhost`:

```bash
npx hardhat run scripts/deploy.js --network localhost
```

This prints the deployed contract address and updates `frontend/src/contract.json` with the new address and ABI.

### 2. Deploy to Sepolia Testnet

Ensure `.env` contains a valid `SEPOLIA_RPC_URL` and a funded Sepolia `PRIVATE_KEY`, then run:

```bash
npx hardhat run scripts/deploy.js --network sepolia
```

This deploys `Escrow` to Sepolia and updates `frontend/src/contract.json` for the frontend.

To run the full automated demo flow on Sepolia with **Nishitha (Buyer)** and **Pranita (Seller)** (`createOrder` → `depositPayment` (0.001 ETH) → `confirmDelivery` → `releasePayment`):

```bash
npx hardhat run scripts/demo-sepolia.js --network sepolia
```

---

## Running the Frontend

Start the Vite dev server:

```bash
npm run dev --prefix frontend
```

Open `http://localhost:5173` in your browser.

### Demo Participants & Connecting MetaMask

In the demo UI and logs, the two participant accounts are labeled **Nishitha (Buyer)** and **Pranita (Seller)** via the public address map in `frontend/src/demoAccounts.json` (no private keys are ever stored in frontend files).

1. Add a custom network in MetaMask (for local testing):
   - **Network Name:** `Hardhat Local`
   - **RPC URL:** `http://127.0.0.1:8545`
   - **Chain ID:** `31337`
   - **Currency Symbol:** `ETH`
2. Import two test accounts from the `npx hardhat node` output (Account #0 as **Nishitha (Buyer)** and Account #1 as **Pranita (Seller)**) via **MetaMask → Account Selector → Add account or hardware wallet → Import account**, and rename them via **Account menu → three dots → Account details → edit name**.
3. Click **Connect Wallet** in the app, create an order as **Nishitha (Buyer)** for **Pranita (Seller)**, and walk through **Deposit Payment → Confirm Delivery → Release Payment**.

> If you restart `npx hardhat node`, clear cached local nonces in MetaMask via **Settings → Advanced → Clear activity tab data**.

---

## Project Structure

```text
escrow-dapp/
├── contracts/
│   └── Escrow.sol              # Solidity ^0.8.20 escrow smart contract
├── scripts/
│   ├── deploy.js               # Deploys Escrow and exports address + ABI to frontend
│   └── demo-sepolia.js         # Runs full Sepolia demo (Nishitha -> Pranita)
├── test/
│   └── Escrow.js               # Hardhat + Chai unit tests
├── frontend/
│   ├── index.html              # Vite HTML entry
│   ├── package.json            # React, Vite, ethers v6 dependencies
│   ├── vite.config.js          # Vite configuration
│   └── src/
│       ├── main.jsx            # React DOM bootstrap
│       ├── App.jsx             # Single-page Escrow UI (MetaMask + ethers v6)
│       ├── App.css             # Application styles
│       ├── contract.json       # Auto-generated deployed contract address & ABI
│       └── demoAccounts.json   # Public address-to-name labels (Nishitha / Pranita)
├── hardhat.config.js           # Hardhat config (Solidity 0.8.20 + Sepolia via dotenv)
├── .env.example                # Environment variable template (no secrets)
├── .gitignore                  # Excludes .env, node_modules, artifacts, cache
├── package.json                # Root Hardhat project dependencies
└── README.md                   # Project documentation
```
