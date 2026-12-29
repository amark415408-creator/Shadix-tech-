<?php
/**
 * SHADIX ESPORTS — Notifications & Support Tickets Endpoint
 */
declare(strict_types=1);
require_once __DIR__ . '/middleware.php';

$user = require_auth($pdo);
$resource = $_GET['resource'] ?? 'notifications';
$method = $_SERVER['REQUEST_METHOD'];

if ($resource === 'notifications') {
    if ($method === 'GET') {
        $stmt = $pdo->prepare('
            SELECT n.id, n.title, n.message, n.type, n.created_at,
                   IF(nr.user_id IS NULL, 0, 1) AS is_read
            FROM notifications n
            LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = ?
            WHERE n.user_id = ? OR (n.user_id IS NULL AND n.target_role IN ("all", ?))
            ORDER BY n.created_at DESC
            LIMIT 50
        ');
        $stmt->execute([(int)$user['id'], (int)$user['id'], $user['role']]);
        json_response(['notifications' => $stmt->fetchAll()]);
    }
    if ($method === 'POST') {
        $stmt = $pdo->prepare('
            INSERT IGNORE INTO notification_reads (notification_id, user_id)
            SELECT id, ? FROM notifications
            WHERE user_id = ? OR (user_id IS NULL AND target_role IN ("all", ?))
        ');
        $stmt->execute([(int)$user['id'], (int)$user['id'], $user['role']]);
        json_response(['ok' => true]);
    }
}

if ($resource === 'support') {
    if ($method === 'GET') {
        $stmt = $pdo->prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC');
        $stmt->execute([(int)$user['id']]);
        json_response(['tickets' => $stmt->fetchAll()]);
    }
    if ($method === 'POST') {
        $body = json_body();
        $category = trim((string)($body['category'] ?? 'Other'));
        $subject = trim((string)($body['subject'] ?? ''));
        $message = trim((string)($body['message'] ?? ''));
        if (strlen($subject) < 3 || strlen($message) < 10) {
            json_response(['error' => 'Provide a subject and message (min 10 chars).'], 400);
        }
        $ins = $pdo->prepare('INSERT INTO support_tickets (user_id, category, subject, message) VALUES (?, ?, ?, ?)');
        $ins->execute([(int)$user['id'], $category, $subject, $message]);
        json_response(['ok' => true], 201);
    }
}

json_response(['error' => 'Invalid resource'], 400);
