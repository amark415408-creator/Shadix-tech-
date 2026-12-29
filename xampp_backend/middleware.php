<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

function get_bearer_token(): ?string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (!str_starts_with($header, 'Bearer ')) {
        return null;
    }
    $token = trim(substr($header, 7));
    return $token !== '' ? $token : null;
}

function require_auth(): array {
    $token = get_bearer_token();
    if ($token === null || !preg_match('/^[a-f0-9]{64}$/i', $token)) {
        json_response(['error' => 'Please sign in to continue.'], 401);
    }

    $tokenHash = hash('sha256', $token);
    $stmt = db()->prepare(
        'SELECT u.* FROM sessions s
         INNER JOIN users u ON s.user_id = u.id
         WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_active = 1
         LIMIT 1'
    );
    $stmt->execute([$tokenHash]);
    $user = $stmt->fetch();

    if (!$user) {
        json_response(['error' => 'Invalid or expired session.'], 401);
    }
    return $user;
}

function require_roles(array $allowedRoles): array {
    $user = require_auth();
    if (!in_array($user['role'], $allowedRoles, true)) {
        json_response(['error' => 'You do not have permission to perform this action.'], 403);
    }
    return $user;
}
