// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FHE, externalEuint64, euint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {SealedRound} from "../contracts/SealedRound.sol";
import {SealedRoundFactory} from "../contracts/SealedRoundFactory.sol";
import {MockUSDT, ConfidentialUSDTMock} from "../contracts/MockTokens.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";

/// Returns junk from transfers and reverts on balance queries: a round must depend on neither.
contract HostileToken {
    address public immutable underlying;

    constructor(address underlying_) {
        underlying = underlying_;
    }

    function rate() external pure returns (uint256) {
        return 1;
    }

    function wrap(address, uint256) external pure returns (euint64) {
        return euint64.wrap(0);
    }

    function confidentialTransfer(address, euint64) external pure returns (euint64) {
        return euint64.wrap(keccak256("a handle the round was never given"));
    }

    function confidentialBalanceOf(address) external pure returns (euint64) {
        revert("must not be asked");
    }
}

/// Runs on Zama's cleartext test stack: proves logic and permissions, NOT secrecy.
/// All participants and readings are synthetic.
contract SealedRoundTest is TestFhevm {
    uint64 constant PRICE = 500_000; // 0.5 mUSDT per kWh
    uint256 constant BASELINE_SLOT = 10; // forge inspect SealedRound storageLayout

    MockUSDT usdt;
    ConfidentialUSDTMock cusdt;
    SealedRoundFactory factory;
    mapping(bytes32 => uint48) measured;
    SealedRound round;

    address sponsor = makeAddr("sponsor");
    address[] who;
    uint256[] userKeys;
    uint256[] meterKeys;

    function setUp() public override {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());
        usdt = new MockUSDT();
        cusdt = new ConfidentialUSDTMock(usdt);
        factory = new SealedRoundFactory(IERC7984ERC20Wrapper(address(cusdt)));
        for (uint256 i; i < 6; ++i) {
            (address a, uint256 k) = makeAddrAndKey(string(abi.encodePacked("participant", vm.toString(i))));
            (, uint256 m) = makeAddrAndKey(string(abi.encodePacked("meter", vm.toString(i))));
            who.push(a);
            userKeys.push(k);
            meterKeys.push(m);
        }
        round = _deploy(6, 200);
        _fund(round);
    }

    // ---- helpers ----

    function _roster(uint256 n) internal view returns (SealedRound.Enrollment[] memory r) {
        r = new SealedRound.Enrollment[](n);
        for (uint256 i; i < n; ++i) {
            r[i] = SealedRound.Enrollment(who[i], vm.addr(meterKeys[i]), 100);
        }
    }

    function _terms(uint64 target) internal view returns (SealedRound.Terms memory) {
        return SealedRound.Terms(
            target, PRICE, uint48(block.timestamp), uint48(block.timestamp + 1 hours), uint48(block.timestamp + 2 hours)
        );
    }

    function _deploy(uint256 n, uint64 target) internal returns (SealedRound r) {
        vm.prank(sponsor);
        r = factory.createRound(_terms(target), _roster(n));
    }

    function _fund(SealedRound r) internal {
        uint256 amount = r.requiredPool();
        usdt.mint(sponsor, amount);
        vm.startPrank(sponsor);
        usdt.approve(address(r), amount);
        r.fund();
        vm.stopPrank();
    }

    function _sealed(SealedRound r, uint256 i, SealedRound.Kind kind, uint64 value)
        internal
        returns (externalEuint64 handle, bytes memory proof, bytes memory sig)
    {
        (handle, proof) = encryptUint64(value, address(r), who[i]);
        // A baseline is stamped before the window; an actual reading inside it.
        uint48 at = kind == SealedRound.Kind.Baseline ? r.baselineStart() : r.baselineDeadline() + 1;
        measured[externalEuint64.unwrap(handle)] = at;
        bytes32 digest = r.readingDigest(who[i], kind, externalEuint64.unwrap(handle), at);
        (uint8 v, bytes32 rs, bytes32 s) = vm.sign(meterKeys[i], digest);
        sig = abi.encodePacked(rs, s, v);
    }

    function _submit(SealedRound r, uint256 i, SealedRound.Kind kind, uint64 value) internal {
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(r, i, kind, value);
        vm.prank(who[i]);
        r.submit(kind, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function _run(uint64[6] memory base, uint64[6] memory actual) internal {
        for (uint256 i; i < 6; ++i) {
            _submit(round, i, SealedRound.Kind.Baseline, base[i]);
        }
        vm.warp(block.timestamp + 1 hours + 1);
        for (uint256 i; i < 6; ++i) {
            _submit(round, i, SealedRound.Kind.Actual, actual[i]);
        }
    }

    function _closeAndResolve(SealedRound r) internal returns (bool met) {
        r.close();
        bytes memory proof;
        (met, proof) = decryptPublicWithSignatures(r.targetMetHandle());
        r.resolve(met, proof);
    }

    function _balance(uint256 i) internal returns (uint64) {
        return decrypt(cusdt.confidentialBalanceOf(who[i]), address(cusdt), userKeys[i]);
    }

    function _metRound() internal {
        // reductions: 40, 60, 0 (used more), 100 (capped from 150), 30, 20 = 250 >= 200
        _run([uint64(100), 200, 80, 300, 90, 50], [uint64(60), 140, 95, 150, 60, 30]);
        assertTrue(_closeAndResolve(round));
    }

    // ---- happy paths ----

    function test_targetMet_paysEachParticipantTheirOwnAmount() public {
        _metRound();
        uint64[6] memory expected = [uint64(40), 60, 0, 100, 30, 20];
        for (uint256 i; i < 6; ++i) {
            round.pay(who[i]);
            assertEq(_balance(i), expected[i] * PRICE);
            assertEq(decrypt(round.payoutOf(who[i]), address(round), userKeys[i]), expected[i] * PRICE);
        }
        round.refund();
        assertEq(plaintextOf(cusdt.confidentialBalanceOf(sponsor)), (600 - 250) * PRICE);
    }

    function test_targetMissed_nobodyPaid_poolReturned() public {
        _run([uint64(100), 100, 100, 100, 100, 100], [uint64(90), 90, 90, 90, 90, 90]);
        assertFalse(_closeAndResolve(round));
        vm.expectRevert(SealedRound.WrongState.selector);
        round.pay(who[0]);
        round.refund();
        assertEq(plaintextOf(cusdt.confidentialBalanceOf(sponsor)), 600 * PRICE);
    }

    function test_fewerThanThreeReports_cancelsAndRevealsNothing() public {
        _submit(round, 0, SealedRound.Kind.Baseline, 100);
        _submit(round, 1, SealedRound.Kind.Baseline, 100);
        vm.warp(block.timestamp + 1 hours + 1);
        _submit(round, 0, SealedRound.Kind.Actual, 10);
        _submit(round, 1, SealedRound.Kind.Actual, 10);
        vm.warp(block.timestamp + 2 hours);
        round.close();
        assertEq(uint8(round.state()), uint8(SealedRound.State.Cancelled));
        assertEq(ebool.unwrap(round.targetMetHandle()), bytes32(0));
        round.refund();
        assertEq(plaintextOf(cusdt.confidentialBalanceOf(sponsor)), 600 * PRICE);
    }

    // ---- attacks ----

    function test_attack_doubleSubmissionRejected() public {
        _submit(round, 0, SealedRound.Kind.Baseline, 100);
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 999);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.AlreadySubmitted.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_replayInOtherRoundRejected() public {
        SealedRound other = _deploy(6, 200);
        _fund(other);
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.BadMeterSignature.selector);
        other.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_replayAsOtherKindRejected() public {
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        vm.prank(who[0]);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.BadMeterSignature.selector);
        round.submit(SealedRound.Kind.Actual, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_stolenCiphertextRejected() public {
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        vm.prank(who[1]);
        vm.expectRevert(SealedRound.BadMeterSignature.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_participantCannotSelfSign() public {
        (externalEuint64 h, bytes memory p) = encryptUint64(999, address(round), who[0]);
        bytes32 digest = round.readingDigest(who[0], SealedRound.Kind.Baseline, externalEuint64.unwrap(h), 1);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(userKeys[0], digest);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.BadMeterSignature.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], abi.encodePacked(r, s, v));
    }

    function test_attack_outsiderRejected() public {
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        vm.prank(sponsor);
        vm.expectRevert(SealedRound.NotEnrolled.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_lateBaselineAndEarlyActualRejected() public {
        (externalEuint64 h, bytes memory p, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Actual, 1);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.OutsideWindow.selector);
        round.submit(SealedRound.Kind.Actual, h, p, measured[externalEuint64.unwrap(h)], sig);

        (h, p, sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.OutsideWindow.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, measured[externalEuint64.unwrap(h)], sig);
    }

    function test_attack_earlyCloseRejected() public {
        vm.expectRevert(SealedRound.OutsideWindow.selector);
        round.close();
    }

    function test_attack_forgedResultRejected() public {
        _run([uint64(100), 100, 100, 100, 100, 100], [uint64(90), 90, 90, 90, 90, 90]);
        round.close();
        (, bytes memory proof) = decryptPublicWithSignatures(round.targetMetHandle());
        vm.expectRevert();
        round.resolve(true, proof);
    }

    function test_attack_doubleClaimRejected() public {
        _metRound();
        round.pay(who[0]);
        vm.expectRevert(SealedRound.AlreadyPaid.selector);
        round.pay(who[0]);
    }

    function test_attack_payoutToOutsiderRejected() public {
        _metRound();
        vm.expectRevert(SealedRound.NothingToPay.selector);
        round.pay(sponsor);
    }

    function test_attack_refundBeforeEveryPayoutRejected() public {
        vm.expectRevert(SealedRound.RefundNotAllowed.selector);
        round.refund();
        _metRound();
        for (uint256 i; i < 5; ++i) {
            round.pay(who[i]);
        }
        vm.warp(block.timestamp + 3650 days);
        vm.expectRevert(SealedRound.RefundNotAllowed.selector);
        round.refund();
        round.pay(who[5]);
        round.refund();
        vm.expectRevert(SealedRound.RefundNotAllowed.selector);
        round.refund();
        assertEq(plaintextOf(cusdt.confidentialBalanceOf(sponsor)), (600 - 250) * PRICE);
    }

    function test_attack_emptyInputProofRejected() public {
        (externalEuint64 h,, bytes memory sig) = _sealed(round, 0, SealedRound.Kind.Baseline, 100);
        uint48 at = measured[externalEuint64.unwrap(h)];
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.MissingProof.selector);
        round.submit(SealedRound.Kind.Baseline, h, "", at, sig);
    }

    function test_attack_actualMeasuredBeforeWindowRejected() public {
        _submit(round, 0, SealedRound.Kind.Baseline, 100);
        (externalEuint64 h, bytes memory p) = encryptUint64(1, address(round), who[0]);
        uint48 early = uint48(block.timestamp);
        bytes32 digest = round.readingDigest(who[0], SealedRound.Kind.Actual, externalEuint64.unwrap(h), early);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(meterKeys[0], digest);
        vm.warp(block.timestamp + 1 hours + 1);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.BadMeasurementTime.selector);
        round.submit(SealedRound.Kind.Actual, h, p, early, abi.encodePacked(r, s, v));
    }

    function test_attack_staleBaselineRejected() public {
        (externalEuint64 h, bytes memory p) = encryptUint64(999, address(round), who[0]);
        uint48 stale = round.baselineStart() - 1;
        bytes32 digest = round.readingDigest(who[0], SealedRound.Kind.Baseline, externalEuint64.unwrap(h), stale);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(meterKeys[0], digest);
        vm.prank(who[0]);
        vm.expectRevert(SealedRound.BadMeasurementTime.selector);
        round.submit(SealedRound.Kind.Baseline, h, p, stale, abi.encodePacked(r, s, v));
    }

    function test_stalledDecryption_expiresAndReturnsPool() public {
        _run([uint64(100), 100, 100, 100, 100, 100], [uint64(10), 10, 10, 10, 10, 10]);
        round.close();
        vm.expectRevert(SealedRound.OutsideWindow.selector);
        round.expire();
        vm.warp(block.timestamp + 7 days + 1);
        round.expire();
        round.refund();
        assertEq(plaintextOf(cusdt.confidentialBalanceOf(sponsor)), 600 * PRICE);
    }

    function test_attack_unboundedDeadlineRejected() public {
        SealedRound.Terms memory t = _terms(200);
        t.readingDeadline = type(uint48).max;
        vm.expectRevert(SealedRound.BadTerms.selector);
        factory.createRound(t, _roster(6));
    }

    function test_attack_mockMintCannotBrickTheWrapper() public {
        vm.expectRevert(MockUSDT.MintCapExceeded.selector);
        usdt.mint(address(cusdt), type(uint64).max);
    }

    function test_factory_vouchesOnlyForItsOwnRounds() public {
        assertTrue(factory.isRound(address(round)));
        vm.prank(sponsor);
        SealedRound rogue = new SealedRound(IERC7984ERC20Wrapper(address(cusdt)), sponsor, _terms(200), _roster(6));
        assertFalse(factory.isRound(address(rogue)));
    }

    function test_attack_hostileTokenReturnValuesAreNeverUsed() public {
        HostileToken hostile = new HostileToken(address(usdt));
        vm.prank(sponsor);
        round = new SealedRound(IERC7984ERC20Wrapper(address(hostile)), sponsor, _terms(200), _roster(6));
        _fund(round);
        _metRound();
        for (uint256 i; i < 6; ++i) {
            round.pay(who[i]);
        }
        round.refund();
        assertEq(decrypt(round.payoutOf(who[0]), address(round), userKeys[0]), 40 * PRICE);
    }

    /// Nobody but the contract may use any stored ciphertext, except a participant on their own payout.
    function test_privacy_permissionsOnEveryStoredCiphertext() public {
        _metRound();
        for (uint256 i; i < 6; ++i) {
            round.pay(who[i]);
        }
        address[4] memory outsiders = [sponsor, who[1], address(factory), address(this)];
        for (uint256 i; i < 6; ++i) {
            // slots: _baseline, _reduction
            bytes32 base = vm.load(address(round), keccak256(abi.encode(who[i], BASELINE_SLOT)));
            bytes32 red = vm.load(address(round), keccak256(abi.encode(who[i], BASELINE_SLOT + 1)));
            assertTrue(base != bytes32(0) && red != bytes32(0));
            bytes32 pay = euint64.unwrap(round.payoutOf(who[i]));
            assertTrue(FHE.isAllowed(euint64.wrap(pay), who[i]));
            for (uint256 j; j < outsiders.length; ++j) {
                if (outsiders[j] == who[i]) continue;
                assertFalse(FHE.isAllowed(euint64.wrap(base), outsiders[j]));
                assertFalse(FHE.isAllowed(euint64.wrap(red), outsiders[j]));
                assertFalse(FHE.isAllowed(euint64.wrap(pay), outsiders[j]));
            }
            assertFalse(FHE.isPubliclyDecryptable(euint64.wrap(base)));
            assertFalse(FHE.isPubliclyDecryptable(euint64.wrap(red)));
            assertFalse(FHE.isPubliclyDecryptable(euint64.wrap(pay)));
        }
    }

    function test_attack_rosterBelowMinimumRejected() public {
        vm.expectRevert(SealedRound.BadRoster.selector);
        this.deployExternal(2, 100);
    }

    function deployExternal(uint256 n, uint64 target) external returns (SealedRound) {
        return factory.createRound(_terms(target), _roster(n));
    }
}
