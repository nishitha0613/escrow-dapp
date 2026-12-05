// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Escrow {
    enum State {
        Created,
        Funded,
        Delivered,
        Completed,
        Cancelled
    }

    struct Order {
        uint256 id;
        address buyer;
        address payable seller;
        uint256 amount;
        State state;
    }

    uint256 private _nextOrderId = 1;
    mapping(uint256 => Order) public orders;

    event OrderCreated(
        uint256 indexed id,
        address indexed buyer,
        address indexed seller,
        uint256 amount
    );
    event PaymentDeposited(
        uint256 indexed id,
        address indexed buyer,
        uint256 amount
    );
    event DeliveryConfirmed(uint256 indexed id, address indexed buyer);
    event PaymentReleased(
        uint256 indexed id,
        address indexed seller,
        uint256 amount
    );
    event OrderCancelled(uint256 indexed id, address indexed buyer);

    function createOrder(
        address payable seller,
        uint256 amount
    ) external returns (uint256 id) {
        require(seller != address(0), "Invalid seller");
        require(seller != msg.sender, "Seller cannot be buyer");
        require(amount > 0, "Amount must be greater than zero");

        id = _nextOrderId++;
        orders[id] = Order({
            id: id,
            buyer: msg.sender,
            seller: seller,
            amount: amount,
            state: State.Created
        });

        emit OrderCreated(id, msg.sender, seller, amount);
    }

    function depositPayment(uint256 id) external payable {
        Order storage order = orders[id];
        require(msg.sender == order.buyer, "Only buyer");
        require(order.state == State.Created, "Invalid order state");
        require(msg.value == order.amount, "Incorrect amount");

        order.state = State.Funded;

        emit PaymentDeposited(id, msg.sender, msg.value);
    }

    function confirmDelivery(uint256 id) external {
        Order storage order = orders[id];
        require(msg.sender == order.buyer, "Only buyer");
        require(order.state == State.Funded, "Invalid order state");

        order.state = State.Delivered;

        emit DeliveryConfirmed(id, msg.sender);
    }

    function releasePayment(uint256 id) external {
        Order storage order = orders[id];
        require(
            msg.sender == order.buyer || msg.sender == order.seller,
            "Not a party"
        );
        require(order.state == State.Delivered, "Invalid order state");

        order.state = State.Completed;
        emit PaymentReleased(id, order.seller, order.amount);

        (bool success, ) = order.seller.call{value: order.amount}("");
        require(success, "Transfer failed");
    }

    function cancelOrder(uint256 id) external {
        Order storage order = orders[id];
        require(msg.sender == order.buyer, "Only buyer");
        require(order.state == State.Created, "Invalid order state");

        order.state = State.Cancelled;

        emit OrderCancelled(id, msg.sender);
    }
}
