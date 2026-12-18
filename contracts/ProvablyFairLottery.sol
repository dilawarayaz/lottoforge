// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title ProvablyFairLottery — educational demo, NOT audited. Never use with real funds.
/// @notice Players enter with a fixed ticket price. The winner is picked with
/// Chainlink VRF (verifiable randomness) so nobody — not even the owner —
/// can predict or rig the result.
interface IVRFCoordinator {
    function requestRandomWords(bytes32 keyHash, uint256 subId, uint16 minConfirmations, uint32 callbackGasLimit, uint32 numWords) external returns (uint256 requestId);
}

contract ProvablyFairLottery {
    address public owner;
    uint256 public ticketPrice;
    uint256 public houseFeeBps; // 500 = 5%
    address[] public players;
    bool public roundOpen;
    uint256 public roundId;
    IVRFCoordinator public coordinator;
    bytes32 public keyHash;
    uint256 public subscriptionId;

    event Entered(uint256 indexed roundId, address indexed player, uint256 ticketIndex);
    event DrawRequested(uint256 indexed roundId, uint256 requestId);
    event Winner(uint256 indexed roundId, address indexed winner, uint256 prize, uint256 fee);

    modifier onlyOwner() { require(msg.sender == owner, "not owner"); _; }

    constructor(uint256 _ticketPrice, uint256 _houseFeeBps, address _coordinator, bytes32 _keyHash, uint256 _subId) {
        owner = msg.sender;
        ticketPrice = _ticketPrice;
        houseFeeBps = _houseFeeBps;
        coordinator = IVRFCoordinator(_coordinator);
        keyHash = _keyHash;
        subscriptionId = _subId;
        roundOpen = true;
        roundId = 1;
    }

    /// Buy one ticket. Each entry is one chance — buy more, win more often.
    function enter() external payable {
        require(roundOpen, "round closed");
        require(msg.value == ticketPrice, "wrong ticket price");
        players.push(msg.sender);
        emit Entered(roundId, msg.sender, players.length - 1);
    }

    function prizePool() public view returns (uint256) {
        return players.length * ticketPrice;
    }

    /// Owner closes entries and asks Chainlink VRF for a random number.
    function draw() external onlyOwner {
        require(roundOpen, "already drawing");
        require(players.length > 0, "no players");
        roundOpen = false;
        uint256 requestId = coordinator.requestRandomWords(keyHash, subscriptionId, 3, 200000, 1);
        emit DrawRequested(roundId, requestId);
    }

    /// Chainlink calls this back with randomness + a proof it was not rigged.
    function fulfillRandomWords(uint256, uint256[] calldata randomWords) external {
        require(msg.sender == address(coordinator), "only VRF coordinator");
        uint256 winnerIndex = randomWords[0] % players.length;
        address winner = players[winnerIndex];
        uint256 pool = prizePool();
        uint256 fee = pool * houseFeeBps / 10000;
        uint256 prize = pool - fee;
        delete players;
        roundId += 1;
        roundOpen = true;
        (bool ok, ) = payable(winner).call{value: prize}("");
        require(ok, "prize transfer failed");
        (bool feeOk, ) = payable(owner).call{value: fee}("");
        require(feeOk, "fee transfer failed");
        emit Winner(roundId - 1, winner, prize, fee);
    }

    function playerCount() external view returns (uint256) { return players.length; }
}
