import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMatchScore, aggregateLeaderboard, formatINR } from './scoring';
import {
  canViewRoomCredentials,
  evaluateRoomAccess,
  formatCountdown,
  isValidFfUid,
  isValidUtr,
  isValidUpiId,
  isValidSafeUrl,
} from './validation';

test('calculateMatchScore applies official Free Fire India placement and kill points', () => {
  const first = calculateMatchScore(1, 8);
  assert.deepEqual(first, {
    placementPoints: 12,
    killPoints: 8,
    totalPoints: 20,
    isBooyah: true,
  });

  const fifth = calculateMatchScore(5, 3);
  assert.deepEqual(fifth, {
    placementPoints: 6,
    killPoints: 3,
    totalPoints: 9,
    isBooyah: false,
  });
});

test('aggregateLeaderboard sorts by total points, then Booyahs, then kills, then best placement', () => {
  const standings = aggregateLeaderboard([
    {
      tournamentId: 1,
      matchNumber: 1,
      teamName: 'Alpha Squad',
      teamTag: 'ALP',
      placement: 2,
      kills: 6,
      placementPoints: 9,
      killPoints: 6,
      totalPoints: 15,
      isBooyah: false,
    },
    {
      tournamentId: 1,
      matchNumber: 1,
      teamName: 'Omega Force',
      teamTag: 'OMG',
      placement: 1,
      kills: 3,
      placementPoints: 12,
      killPoints: 3,
      totalPoints: 15,
      isBooyah: true,
    },
    {
      tournamentId: 1,
      matchNumber: 1,
      teamName: 'Beta Esports',
      teamTag: 'BTA',
      placement: 3,
      kills: 10,
      placementPoints: 8,
      killPoints: 10,
      totalPoints: 18,
      isBooyah: false,
    },
  ]);

  assert.equal(standings[0].teamName, 'Beta Esports');
  assert.equal(standings[1].teamName, 'Omega Force');
  assert.equal(standings[2].teamName, 'Alpha Squad');
});

test('evaluateRoomAccess enforces exact 15-minute pre-match unlock window', () => {
  const now = Date.UTC(2026, 11, 29, 12, 0, 0);
  const in30Min = new Date(now + 30 * 60 * 1000);
  const in14Min = new Date(now + 14 * 60 * 1000);

  // Blocked 30 mins before match even when approved + published
  const locked = evaluateRoomAccess({
    paymentStatus: 'approved',
    roomPublished: true,
    startsAt: in30Min,
    userRole: 'captain',
    nowMs: now,
  });
  assert.equal(locked.allowed, false);
  assert.equal(locked.reason, 'waiting_window');
  assert.equal(locked.msRemaining, 15 * 60 * 1000);

  // Unlocked when within 15 mins before match
  const unlocked = evaluateRoomAccess({
    paymentStatus: 'approved',
    roomPublished: true,
    startsAt: in14Min,
    userRole: 'captain',
    nowMs: now,
  });
  assert.equal(unlocked.allowed, true);
  assert.equal(unlocked.reason, 'unlocked');

  // Unlocked early when admin sets roomEarlyOverride
  const override = evaluateRoomAccess({
    paymentStatus: 'approved',
    roomPublished: true,
    roomEarlyOverride: true,
    startsAt: in30Min,
    userRole: 'participant',
    nowMs: now,
  });
  assert.equal(override.allowed, true);

  // Staff always allowed
  const staff = evaluateRoomAccess({
    paymentStatus: 'pending',
    roomPublished: false,
    startsAt: in30Min,
    userRole: 'moderator',
    nowMs: now,
  });
  assert.equal(staff.allowed, true);
  assert.equal(staff.reason, 'staff');
});

test('canViewRoomCredentials and validators work correctly', () => {
  assert.equal(canViewRoomCredentials('pending', true, 'participant'), false);
  assert.equal(canViewRoomCredentials('approved', true, 'captain'), true);
  assert.equal(isValidSafeUrl('https://example.com/proof.png'), true);
  assert.equal(isValidSafeUrl('javascript:alert(1)'), false);
  assert.equal(isValidFfUid('1234567890'), true);
  assert.equal(isValidUtr('412398765432'), true);
  assert.equal(isValidUpiId('shadixesports@upi'), true);
  assert.equal(isValidUpiId('not-a-upi'), false);
  assert.equal(formatCountdown(905000), '00:15:05');
  assert.equal(formatINR(50000), '₹50,000');
});
