<?php
/**
 * SHADIX ESPORTS — My Matches & 15-Minute Pre-Match Room ID/Password Gate
 * Only returns Room ID & Password when approved/free AND (room_early_override OR starts_at - now <= 15 mins)
 */
declare(strict_types=1);
require_once __DIR__ . '/middleware.php';

$user = require_auth($pdo);
$isStaff = in_array($user['role'], ['admin', 'moderator'], true);

$sql = '
  SELECT r.id, r.tournament_id, r.team_name_snapshot, r.slot_number, r.payment_status, r.payment_method,
         t.title, t.mode, t.map_name, t.starts_at, t.status AS tournament_status,
         t.room_published, t.room_early_override, t.room_id, t.room_password
  FROM registrations r
  INNER JOIN tournaments t ON t.id = r.tournament_id
  WHERE r.user_id = ?
  ORDER BY r.created_at DESC
';
$stmt = $pdo->prepare($sql);
$stmt->execute([(int)$user['id']]);
$rows = $stmt->fetchAll();

$nowTs = time();
$windowSeconds = 15 * 60; // 15 minutes before match start
$matches = [];

foreach ($rows as $row) {
    $approved = in_array($row['payment_status'], ['approved', 'free'], true);
    $startsTs = strtotime((string)$row['starts_at']);
    $unlockTs = $startsTs - $windowSeconds;
    $withinWindow = $nowTs >= $unlockTs;
    $canView = $isStaff || ($approved && (int)$row['room_published'] === 1 && ((int)$row['room_early_override'] === 1 || $withinWindow));

    $matches[] = [
        'id'              => (int)$row['id'],
        'tournamentTitle' => $row['title'],
        'mode'            => $row['mode'],
        'mapName'         => $row['map_name'],
        'startsAt'        => $row['starts_at'],
        'slotNumber'      => $row['slot_number'],
        'paymentStatus'   => $row['payment_status'],
        'canViewRoom'     => $canView,
        'unlockInSeconds' => max(0, $unlockTs - $nowTs),
        'roomId'          => $canView ? $row['room_id'] : null,
        'roomPassword'    => $canView ? $row['room_password'] : null,
    ];
}

json_response(['matches' => $matches]);
