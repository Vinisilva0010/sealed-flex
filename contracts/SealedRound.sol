// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";

/// @title One sealed peak-reduction round.
/// @notice Participants submit meter-signed encrypted readings. The contract sums the reductions
/// without anyone decrypting them, publishes only whether the collective target was met, and pays
/// each participant a confidential amount. All terms are immutable.
/// @dev The token sees every payout amount, so it must be trusted: use rounds created by
/// SealedRoundFactory, and check `isRound` before encrypting anything for a round. When the target is
/// met the sponsor can derive the total paid from the amount returned to them.
contract SealedRound is EIP712 {
    using SafeERC20 for IERC20;

    enum Kind {
        Baseline,
        Actual
    }

    enum State {
        Created,
        Open,
        Closed,
        Resolved,
        Cancelled
    }

    struct Enrollment {
        address participant;
        address meter;
        uint64 capKwh;
    }

    struct Terms {
        uint64 targetKwh;
        uint64 pricePerKwh; // confidential token base units per kWh
        uint48 baselineStart; // oldest acceptable baseline measurement
        uint48 baselineDeadline;
        uint48 readingDeadline;
    }

    uint256 public constant MIN_PARTICIPANTS = 3;
    uint256 public constant MAX_PARTICIPANTS = 32;
    uint64 public constant MAX_READING_KWH = 1e9;
    uint64 public constant MAX_CAP_KWH = 1e9;
    uint64 public constant MAX_PRICE = 1e9;
    uint256 public constant MAX_DURATION = 30 days;
    /// @notice If no KMS proof arrives this long after closing, the round can be cancelled.
    uint256 public constant RESOLVE_TIMEOUT = 7 days;
    bytes32 public constant READING_TYPEHASH =
        keccak256("Reading(address participant,uint8 kind,bytes32 handle,uint48 measuredAt)");

    address public immutable sponsor;
    IERC7984ERC20Wrapper public immutable token;
    uint64 public immutable targetKwh;
    uint64 public immutable pricePerKwh;
    uint48 public immutable baselineStart;
    uint48 public immutable baselineDeadline;
    uint48 public immutable readingDeadline;
    uint64 public immutable totalCapKwh;

    State public state;
    bool public targetMet;
    bool public refunded;
    uint48 public closedAt;
    uint256 public completeCount;
    uint256 public paidCount;

    address[] internal _roster;
    mapping(address => Enrollment) public enrollmentOf;
    mapping(address => bool) public hasBaseline;
    mapping(address => bool) public hasActual;
    mapping(address => bool) public paid;

    mapping(address => euint64) internal _baseline;
    mapping(address => euint64) internal _reduction;
    mapping(address => euint64) internal _payout;
    euint64 internal _total;
    euint64 internal _spent;
    ebool internal _met;

    event Funded(uint256 poolUnderlying);
    event ReadingSealed(address indexed participant, Kind indexed kind);
    event Closed(bytes32 targetMetHandle);
    event Cancelled(uint256 completeCount);
    event Resolved(bool targetMet);
    event Paid(address indexed participant);
    event Refunded();

    error BadTerms();
    error BadRoster();
    error WrongState();
    error NotSponsor();
    error NotEnrolled();
    error OutsideWindow();
    error AlreadySubmitted();
    error MissingBaseline();
    error MissingProof();
    error BadMeasurementTime();
    error BadMeterSignature();
    error NothingToPay();
    error AlreadyPaid();
    error RefundNotAllowed();

    constructor(IERC7984ERC20Wrapper token_, address sponsor_, Terms memory terms, Enrollment[] memory members)
        EIP712("SealedFlex", "1")
    {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());

        if (
            terms.targetKwh == 0 || terms.pricePerKwh == 0 || terms.pricePerKwh > MAX_PRICE
                || terms.readingDeadline > block.timestamp + MAX_DURATION || terms.baselineStart > block.timestamp || terms.baselineDeadline <= block.timestamp || terms.readingDeadline <= terms.baselineDeadline
        ) revert BadTerms();
        if (members.length < MIN_PARTICIPANTS || members.length > MAX_PARTICIPANTS) revert BadRoster();

        uint64 caps;
        for (uint256 i; i < members.length; ++i) {
            Enrollment memory e = members[i];
            if (
                e.participant == address(0) || e.meter == address(0) || e.capKwh == 0 || e.capKwh > MAX_CAP_KWH
                    || enrollmentOf[e.participant].capKwh != 0
            ) revert BadRoster();
            for (uint256 j; j < i; ++j) {
                if (members[j].meter == e.meter) revert BadRoster();
            }
            enrollmentOf[e.participant] = e;
            _roster.push(e.participant);
            caps += e.capKwh;
        }
        if (terms.targetKwh > caps || uint256(terms.pricePerKwh) * caps > type(uint64).max) revert BadTerms();

        sponsor = sponsor_;
        token = token_;
        targetKwh = terms.targetKwh;
        pricePerKwh = terms.pricePerKwh;
        baselineStart = terms.baselineStart;
        baselineDeadline = terms.baselineDeadline;
        readingDeadline = terms.readingDeadline;
        totalCapKwh = caps;
    }

    function roster() external view returns (address[] memory) {
        return _roster;
    }

    /// @notice Public size of the reward pool in underlying token units. Covers every cap in full.
    function requiredPool() public view returns (uint256) {
        return uint256(pricePerKwh) * totalCapKwh * token.rate();
    }

    /// @notice Sponsor deposits the public pool (approve the underlying first). It is wrapped into
    /// the confidential token, so every later payment is private and always covered.
    function fund() external {
        if (msg.sender != sponsor) revert NotSponsor();
        if (state != State.Created) revert WrongState();
        if (block.timestamp > baselineDeadline) revert OutsideWindow();
        state = State.Open;

        uint256 amount = requiredPool();
        IERC20 underlying = IERC20(token.underlying());
        underlying.safeTransferFrom(msg.sender, address(this), amount);
        underlying.forceApprove(address(token), amount);
        token.wrap(address(this), amount);
        emit Funded(amount);
    }

    /// @notice Store a sealed reading for the caller. Write-once per kind.
    /// @dev The input proof binds the ciphertext to this contract and the caller; the meter
    /// signature binds it to this round, chain, participant and kind.
    function submit(
        Kind kind,
        externalEuint64 encrypted,
        bytes calldata inputProof,
        uint48 measuredAt,
        bytes calldata meterSignature
    ) external {
        if (state != State.Open) revert WrongState();
        Enrollment memory e = enrollmentOf[msg.sender];
        if (e.capKwh == 0) revert NotEnrolled();

        // An empty proof would skip verification and accept any handle the caller can already use.
        if (inputProof.length == 0) revert MissingProof();
        bytes32 digest = readingDigest(msg.sender, kind, externalEuint64.unwrap(encrypted), measuredAt);
        if (ECDSA.recover(digest, meterSignature) != e.meter) revert BadMeterSignature();

        if (kind == Kind.Baseline) {
            if (block.timestamp > baselineDeadline) revert OutsideWindow();
            if (hasBaseline[msg.sender]) revert AlreadySubmitted();
            hasBaseline[msg.sender] = true;

            euint64 value = FHE.min(FHE.fromExternal(encrypted, inputProof), MAX_READING_KWH);
            FHE.allowThis(value);
            _baseline[msg.sender] = value;
        } else {
            if (block.timestamp <= baselineDeadline || block.timestamp > readingDeadline) revert OutsideWindow();
            if (!hasBaseline[msg.sender]) revert MissingBaseline();
            if (hasActual[msg.sender]) revert AlreadySubmitted();
            hasActual[msg.sender] = true;
            ++completeCount;

            euint64 actual = FHE.fromExternal(encrypted, inputProof);
            euint64 base = _baseline[msg.sender];
            euint64 saved = FHE.select(FHE.gt(base, actual), FHE.sub(base, actual), FHE.asEuint64(0));
            euint64 reduction = FHE.min(saved, e.capKwh);
            FHE.allowThis(reduction);
            _reduction[msg.sender] = reduction;

            _total = FHE.add(_total, reduction);
            FHE.allowThis(_total);
        }
        // A baseline is measured before the event window opens, an actual reading inside it.
        // Checked last so window errors are reported first; any revert undoes the whole call.
        if (
            measuredAt > block.timestamp || measuredAt < baselineStart
                || (kind == Kind.Baseline) != (measuredAt <= baselineDeadline)
        ) {
            revert BadMeasurementTime();
        }
        emit ReadingSealed(msg.sender, kind);
    }

    /// @notice Anyone may close once every participant has reported or the window has ended.
    /// Fewer than MIN_PARTICIPANTS complete reports cancels the round and nothing is revealed.
    function close() external {
        if (state != State.Open) revert WrongState();
        if (completeCount < _roster.length && block.timestamp <= readingDeadline) revert OutsideWindow();

        if (completeCount < MIN_PARTICIPANTS) {
            state = State.Cancelled;
            emit Cancelled(completeCount);
            return;
        }
        state = State.Closed;
        closedAt = uint48(block.timestamp);
        _met = FHE.ge(_total, targetKwh);
        FHE.allowThis(_met);
        FHE.makePubliclyDecryptable(_met);
        emit Closed(ebool.unwrap(_met));
    }

    /// @notice Publish the one public result. Only a value signed by the Zama KMS is accepted.
    function resolve(bool met, bytes calldata decryptionProof) external {
        if (state != State.Closed) revert WrongState();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(_met);
        FHE.checkSignatures(handles, abi.encode(met), decryptionProof);

        state = State.Resolved;
        targetMet = met;
        emit Resolved(met);
    }

    /// @notice Escape hatch if the KMS never answers: cancel so the pool is not locked forever.
    /// Anyone holding the public proof can call `resolve` during the whole timeout.
    function expire() external {
        if (state != State.Closed) revert WrongState();
        if (block.timestamp <= closedAt + RESOLVE_TIMEOUT) revert OutsideWindow();
        state = State.Cancelled;
        emit Cancelled(completeCount);
    }

    /// @notice Send a participant their confidential payout. Anyone may trigger it; the money can
    /// only go to the enrolled participant.
    function pay(address participant) external {
        if (state != State.Resolved || !targetMet) revert WrongState();
        if (!hasActual[participant]) revert NothingToPay();
        if (paid[participant]) revert AlreadyPaid();
        paid[participant] = true;
        ++paidCount;

        // Only handles computed here are ever shared: nothing returned by the token is trusted.
        euint64 amount = FHE.mul(_reduction[participant], pricePerKwh);
        FHE.allowThis(amount);
        FHE.allow(amount, participant);
        _payout[participant] = amount;
        _spent = FHE.add(_spent, amount);
        FHE.allowThis(_spent);
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(participant, amount);
        emit Paid(participant);
    }

    /// @notice Return what is left to the sponsor: after a cancelled or missed round, or, when the
    /// target was met, only once every earned payout has been sent (`pay` is permissionless).
    function refund() external {
        bool allowed = state == State.Cancelled
            || (state == State.Resolved && (!targetMet || paidCount == completeCount));
        if (!allowed || refunded) revert RefundNotAllowed();
        refunded = true;

        euint64 rest = FHE.sub(FHE.asEuint64(uint64(uint256(pricePerKwh) * totalCapKwh)), _spent);
        FHE.allowTransient(rest, address(token));
        token.confidentialTransfer(sponsor, rest);
        emit Refunded();
    }

    function readingDigest(address participant, Kind kind, bytes32 handle, uint48 measuredAt)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(READING_TYPEHASH, participant, kind, handle, measuredAt)));
    }

    /// @notice Encrypted payout of a participant; only that participant can decrypt it.
    function payoutOf(address participant) external view returns (euint64) {
        return _payout[participant];
    }

    /// @notice Encrypted handle of the public result, available once closed.
    function targetMetHandle() external view returns (ebool) {
        return _met;
    }
}
