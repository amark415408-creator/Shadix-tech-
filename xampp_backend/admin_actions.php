<?php
/**
 * SHADIX ESPORTS — Admin & Moderator Action Endpoint
 * Handles: Review wallet deposits/withdrawals, approve UPI entries, publish room (+15m override), broadcast notifications
 */
declare(strict_types=1);
require_once __DIR__ . '/middleware.php';

$staff = require_roles($pdo, ['moderator', 'admin']);
$body = json_body();
$action = $body['action'] ?? '';

if ($action === 'review_wallet') {
    $txnId = (int)($body['txn_id'] ?? 0);
    $decision = ($body['decision'] ?? '') === 'approved' ? 'approved' : 'rejected';

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE id = ? FOR UPDATE');
        $stmt->execute([$txnId]);
        $txn = $stmt->fetch();
        if (!$txn || $txn['status'] !== 'pending') {
            $pdo->rollBack();
            json_response(['error' => 'Transaction not found or already processed.'], 409);
        }

        if ($txn['type'] === 'deposit' && $decision === 'approved') {
            $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?')
                ->execute([(int)$txn['amount'], (int)$txn['user_id']]);
        }
        if ($txn['type'] === 'withdrawal' && $decision === 'rejected') {
            // Refund balance on rejected withdrawal
            $pdo->prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?')
                ->execute([(int)$txn['amount'], (int)$txn['user_id']]);
        }

        $pdo->prepare('UPDATE wallet_transactions SET status = ?, reviewed_by_user_id = ? WHERE id = ?')
            ->execute([$decision, (int)$staff['id'], $txnId]);
        $pdo->commit();
        json_response(['ok' => true]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_response(['error' => 'Review failed'], 500);
    }
}

if ($action === 'publish_room') {
    $tournamentId = (int)($body['tournament_id'] ?? 0);
    $roomId = trim((string)($body['room_id'] ?? ''));
    $roomPassword = trim((string)($body['room_password'] ?? ''));
    $published = !empty($body['room_published']) ? 1 : 0;
    $earlyOverride = !empty($body['room_early_override']) ? 1 : 0;

    $stmt = $pdo->prepare('UPDATE tournaments SET room_id = ?, room_password = ?, room_published = ?, room_early_override = ? WHERE id = ?');
    $stmt->execute([$roomId, $roomPassword, $published, $earlyOverride, $tournamentId]);
    json_response(['ok' => true]);
}

if ($action === 'send_notification') {
    $title = trim((string)($body['title'] ?? ''));
    $message = trim((string)($body['message'] ?? ''));
    $targetRole = trim((string)($body['target_role'] ?? 'all'));
    if (strlen($title) < 3 || strlen($message) < 5) {
        json_response(['error' => 'Title and message are required.'], 400);
    }
    $stmt = $pdo->prepare('INSERT INTO notifications (target_role, title, message, created_by_user_id) VALUES (?, ?, ?, ?)');
    $stmt->execute([$targetRole, $title, $message, (int)$staff['id']]);
    json_response(['ok' => true], 201);
}

json_response(['error' => 'Unknown admin action'], 400);
