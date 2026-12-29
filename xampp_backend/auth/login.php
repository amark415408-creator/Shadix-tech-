<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$input = json_input();
$email = strtolower(trim((string) ($input['email'] ?? '')));
$password = (string) ($input['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
    json_response(['error' => 'Email and password are required.'], 400);
}

$stmt = db()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    json_response(['error' => 'Invalid email or password.'], 401);
}
if ((int) $user['is_active'] !== 1) {
    json_response(['error' => 'Account suspended. Contact administrator.'], 403);
}

$session = create_session((int) $user['id']);
json_response([
    'user' => sanitize_user($user),
    'token' => $session['token'],
    'expiresAt' => $session['expiresAt'],
]);
