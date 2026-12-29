<?php
declare(strict_types=1);

require_once __DIR__ . '/../config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$input = json_input();
$email = strtolower(trim((string) ($input['email'] ?? '')));
$code = trim((string) ($input['code'] ?? ''));
$newPassword = (string) ($input['newPassword'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !preg_match('/^\d{6}$/', $code)) {
    json_response(['error' => 'Invalid email or 6-digit code.'], 400);
}
if (strlen($newPassword) < 8) {
    json_response(['error' => 'New password must be at least 8 characters.'], 400);
}

$uStmt = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$uStmt->execute([$email]);
$user = $uStmt->fetch();

if (!$user) {
    json_response(['error' => 'Invalid or expired recovery code.'], 400);
}

$tStmt = db()->prepare(
    'SELECT * FROM password_reset_tokens
     WHERE user_id = ? AND used_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1'
);
$tStmt->execute([(int) $user['id']]);
$token = $tStmt->fetch();

if (!$token || (int) $token['attempts'] >= 5) {
    json_response(['error' => 'Invalid or expired recovery code.'], 400);
}

$expected = hash('sha256', $user['id'] . ':' . $code);
if (!hash_equals($token['code_hash'], $expected)) {
    $inc = db()->prepare('UPDATE password_reset_tokens SET attempts = attempts + 1 WHERE id = ?');
    $inc->execute([(int) $token['id']]);
    json_response(['error' => 'Invalid or expired recovery code.'], 400);
}

$newHash = password_hash($newPassword, PASSWORD_DEFAULT);

$pdo = db();
$pdo->beginTransaction();
try {
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([$newHash, (int) $user['id']]);
    $pdo->prepare('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?')->execute([(int) $token['id']]);
    // Revoke all previous sessions after password reset
    $pdo->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([(int) $user['id']]);
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_response(['error' => 'Could not reset password.'], 500);
}

json_response(['ok' => true, 'message' => 'Password updated successfully.']);
