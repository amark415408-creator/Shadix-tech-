<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$input = json_input();
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');
$displayName = trim((string) ($input['displayName'] ?? ''));
$ign = trim((string) ($input['ign'] ?? ''));
$ffUid = trim((string) ($input['ffUid'] ?? ''));
$phone = trim((string) ($input['phone'] ?? ''));
$accountType = (string) ($input['accountType'] ?? 'participant');

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(['error' => 'Enter a valid email address.'], 400);
}
if (strlen($password) < 8) {
    json_response(['error' => 'Password must be at least 8 characters.'], 400);
}
if (strlen($displayName) < 2 || strlen($displayName) > 60) {
    json_response(['error' => 'Display name must be between 2 and 60 characters.'], 400);
}
if ($ffUid !== '' && !preg_match('/^\d{6,14}$/', $ffUid)) {
    json_response(['error' => 'Free Fire India UID must be 6-14 digits.'], 400);
}

// Public signup only allows participant or captain (never admin/moderator)
$role = in_array($accountType, ['participant', 'captain'], true) ? $accountType : 'participant';

$check = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$check->execute([$email]);
if ($check->fetch()) {
    json_response(['error' => 'An account with this email already exists.'], 409);
}

$passwordHash = password_hash($password, PASSWORD_DEFAULT);

$insert = db()->prepare(
    'INSERT INTO users (email, password_hash, display_name, ign, ff_uid, phone, role)
     VALUES (?, ?, ?, ?, ?, ?, ?)'
);
$insert->execute([
    $email,
    $passwordHash,
    $displayName,
    $ign !== '' ? $ign : null,
    $ffUid !== '' ? $ffUid : null,
    $phone !== '' ? $phone : null,
    $role,
]);

$userId = (int) db()->lastInsertId();
$session = create_session($userId);

$fetch = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
$fetch->execute([$userId]);
$user = $fetch->fetch();

json_response([
    'user' => sanitize_user($user),
    'token' => $session['token'],
    'expiresAt' => $session['expiresAt'],
], 201);
