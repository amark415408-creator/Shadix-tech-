<?php
declare(strict_types=1);

require_once __DIR__ . '/../middleware.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$token = get_bearer_token();
if ($token !== null) {
    $tokenHash = hash('sha256', $token);
    $stmt = db()->prepare('DELETE FROM sessions WHERE token_hash = ?');
    $stmt->execute([$tokenHash]);
}

json_response(['ok' => true]);
