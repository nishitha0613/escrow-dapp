const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Escrow", function () {
  const State = {
    Created: 0n,
    Funded: 1n,
    Delivered: 2n,
    Completed: 3n,
    Cancelled: 4n,
  };

  let escrow;
  let buyer;
  let seller;
  let other;
  const orderAmount = ethers.parseEther("1.0");

  beforeEach(async function () {
    [buyer, seller, other] = await ethers.getSigners();
    const Escrow = await ethers.getContractFactory("Escrow");
    escrow = await Escrow.deploy();
    await escrow.waitForDeployment();
  });

  describe("Order Creation", function () {
    it("should reject invalid seller or zero amount", async function () {
      await expect(
        escrow.connect(buyer).createOrder(ethers.ZeroAddress, orderAmount)
      ).to.be.revertedWith("Invalid seller");

      await expect(
        escrow.connect(buyer).createOrder(buyer.address, orderAmount)
      ).to.be.revertedWith("Seller cannot be buyer");

      await expect(
        escrow.connect(buyer).createOrder(seller.address, 0)
      ).to.be.revertedWith("Amount must be greater than zero");
    });
  });

  describe("Happy Path", function () {
    it("should complete full happy path: create -> deposit -> confirm delivery -> release payment", async function () {
      // 1. Buyer creates order
      const createTx = await escrow
        .connect(buyer)
        .createOrder(seller.address, orderAmount);

      await expect(createTx)
        .to.emit(escrow, "OrderCreated")
        .withArgs(1n, buyer.address, seller.address, orderAmount);

      let order = await escrow.orders(1n);
      expect(order.id).to.equal(1n);
      expect(order.buyer).to.equal(buyer.address);
      expect(order.seller).to.equal(seller.address);
      expect(order.amount).to.equal(orderAmount);
      expect(order.state).to.equal(State.Created);

      // 2. Buyer deposits payment
      const depositTx = await escrow
        .connect(buyer)
        .depositPayment(1n, { value: orderAmount });

      await expect(depositTx)
        .to.emit(escrow, "PaymentDeposited")
        .withArgs(1n, buyer.address, orderAmount);

      await expect(depositTx).to.changeEtherBalances(
        [buyer, escrow],
        [-orderAmount, orderAmount]
      );

      order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Funded);

      // 3. Buyer confirms delivery
      const confirmTx = await escrow.connect(buyer).confirmDelivery(1n);

      await expect(confirmTx)
        .to.emit(escrow, "DeliveryConfirmed")
        .withArgs(1n, buyer.address);

      order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Delivered);

      // 4. Release payment to seller
      const releaseTx = await escrow.connect(buyer).releasePayment(1n);

      await expect(releaseTx)
        .to.emit(escrow, "PaymentReleased")
        .withArgs(1n, seller.address, orderAmount);

      await expect(releaseTx).to.changeEtherBalances(
        [escrow, seller],
        [-orderAmount, orderAmount]
      );

      order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Completed);
    });

    it("should also allow seller to release payment after delivery", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);
      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });
      await escrow.connect(buyer).confirmDelivery(1n);

      const releaseTx = await escrow.connect(seller).releasePayment(1n);
      await expect(releaseTx)
        .to.emit(escrow, "PaymentReleased")
        .withArgs(1n, seller.address, orderAmount);

      await expect(releaseTx).to.changeEtherBalances(
        [escrow, seller],
        [-orderAmount, orderAmount]
      );

      const order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Completed);
    });
  });

  describe("Deposit Payment Validations", function () {
    it("should revert on wrong deposit amount", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);

      const tooLittle = ethers.parseEther("0.5");
      await expect(
        escrow.connect(buyer).depositPayment(1n, { value: tooLittle })
      ).to.be.revertedWith("Incorrect amount");

      const tooMuch = ethers.parseEther("1.5");
      await expect(
        escrow.connect(buyer).depositPayment(1n, { value: tooMuch })
      ).to.be.revertedWith("Incorrect amount");

      const order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Created);
    });
  });

  describe("Delivery Confirmation Validations", function () {
    it("should revert when seller calls confirmDelivery", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);
      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });

      await expect(
        escrow.connect(seller).confirmDelivery(1n)
      ).to.be.revertedWith("Only buyer");
    });
  });

  describe("Payment Release Validations", function () {
    it("should revert on release before delivery", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);

      // Attempt release while Created
      await expect(
        escrow.connect(buyer).releasePayment(1n)
      ).to.be.revertedWith("Invalid order state");

      // Fund the order, still not delivered
      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });

      await expect(
        escrow.connect(buyer).releasePayment(1n)
      ).to.be.revertedWith("Invalid order state");

      await expect(
        escrow.connect(seller).releasePayment(1n)
      ).to.be.revertedWith("Invalid order state");
    });

    it("should revert on double release", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);
      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });
      await escrow.connect(buyer).confirmDelivery(1n);

      await escrow.connect(buyer).releasePayment(1n);

      await expect(
        escrow.connect(buyer).releasePayment(1n)
      ).to.be.revertedWith("Invalid order state");

      await expect(
        escrow.connect(seller).releasePayment(1n)
      ).to.be.revertedWith("Invalid order state");
    });

    it("should revert when non-party calls releasePayment", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);
      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });
      await escrow.connect(buyer).confirmDelivery(1n);

      await expect(
        escrow.connect(other).releasePayment(1n)
      ).to.be.revertedWith("Not a party");
    });
  });

  describe("Order Cancellation", function () {
    it("should allow buyer to cancel an unfunded order", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);

      const cancelTx = await escrow.connect(buyer).cancelOrder(1n);
      await expect(cancelTx)
        .to.emit(escrow, "OrderCancelled")
        .withArgs(1n, buyer.address);

      const order = await escrow.orders(1n);
      expect(order.state).to.equal(State.Cancelled);

      // Cannot deposit into a cancelled order
      await expect(
        escrow.connect(buyer).depositPayment(1n, { value: orderAmount })
      ).to.be.revertedWith("Invalid order state");
    });

    it("should revert when cancelling a funded order or when non-buyer cancels", async function () {
      await escrow.connect(buyer).createOrder(seller.address, orderAmount);

      await expect(escrow.connect(seller).cancelOrder(1n)).to.be.revertedWith(
        "Only buyer"
      );

      await escrow.connect(buyer).depositPayment(1n, { value: orderAmount });

      await expect(escrow.connect(buyer).cancelOrder(1n)).to.be.revertedWith(
        "Invalid order state"
      );
    });
  });
});
