<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$input = json_input();
$email = strtolower(trim((string) ($input['email'] ?? '')));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    json_response(['error' => 'Enter a valid email address.'], 400);
}

$base = [
    'ok' => true,
    'message' => 'If an account exists with that email, a 6-digit recovery code has been sent (valid 15 minutes).',
];

$stmt = db()->prepare('SELECT id FROM users WHERE email = ? AND is_active = 1 LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if ($user) {
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $codeHash = hash('sha256', $user['id'] . ':' . $code);
    $expiresAt = (new DateTimeImmutable('+15 minutes'))->format('Y-m-d H:i:s');

    $ins = db()->prepare(
        'INSERT INTO password_reset_tokens (user_id, code_hash, expires_at) VALUES (?, ?, ?)'
    );
    $ins->execute([(int) $user['id'], $codeHash, $expiresAt]);

    // Configure PHPMailer / SMTP in production to email $code to $email.
}

json_response($base);
