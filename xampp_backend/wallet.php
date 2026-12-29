<?php
/**
 * SHADIX ESPORTS — Wallet Endpoint (Add Money / Withdraw / History)
 * Compatible with XAMPP PHP 8.0+ & MySQL 8+ (PDO prepared statements)
 */
declare(strict_types=1);
require_once __DIR__ . '/middleware.php';

$user = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT wallet_balance, winning_total, referral_code FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([(int)$user['id']]);
    $wallet = $stmt->fetch();

    $txStmt = $pdo->prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50');
    $txStmt->execute([(int)$user['id']]);
    json_response([
        'wallet_balance' => (int)($wallet['wallet_balance'] ?? 0),
        'winning_total'  => (int)($wallet['winning_total'] ?? 0),
        'referral_code'  => $wallet['referral_code'] ?? null,
        'transactions'   => $txStmt->fetchAll(),
    ]);
}

if ($method === 'POST') {
    $body = json_body();
    $action = $body['action'] ?? '';
    $amount = (int)($body['amount'] ?? 0);

    if ($action === 'deposit') {
        $utr = trim((string)($body['utr'] ?? ''));
        if ($amount < 20 || $amount > 50000) {
            json_response(['error' => 'Deposit amount must be between INR 20 and 50,000.'], 400);
        }
        if (!preg_match('/^[A-Za-z0-9]{8,24}$/', $utr)) {
            json_response(['error' => 'Enter a valid 8–24 character UPI UTR reference.'], 400);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO wallet_transactions (user_id, type, amount, status, utr, note) VALUES (?, "deposit", ?, "pending", ?, "Manual UPI Add Money")'
        );
        $stmt->execute([(int)$user['id'], $amount, $utr]);
        json_response(['ok' => true, 'message' => 'Deposit request submitted for admin approval.'], 201);
    }

    if ($action === 'withdraw') {
        $upiId = trim((string)($body['upi_id'] ?? ''));
        if ($amount < 50 || $amount > 50000) {
            json_response(['error' => 'Withdrawal must be between INR 50 and 50,000.'], 400);
        }
        if (!preg_match('/^[A-Za-z0-9.\-_]{2,64}@[A-Za-z]{2,32}$/', $upiId)) {
            json_response(['error' => 'Enter a valid UPI ID (e.g. name@oksbi).'], 400);
        }

        // Atomic debit inside transaction prevents double-withdraw race conditions
        $pdo->beginTransaction();
        try {
            $debit = $pdo->prepare(
                'UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ? AND wallet_balance >= ?'
            );
            $debit->execute([$amount, (int)$user['id'], $amount]);
            if ($debit->rowCount() === 0) {
                $pdo->rollBack();
                json_response(['error' => 'Insufficient wallet balance.'], 400);
            }
            $ins = $pdo->prepare(
                'INSERT INTO wallet_transactions (user_id, type, amount, status, upi_id, note) VALUES (?, "withdrawal", ?, "pending", ?, "UPI Withdrawal Request")'
            );
            $ins->execute([(int)$user['id'], $amount, $upiId]);
            $pdo->commit();
            json_response(['ok' => true, 'message' => 'Withdrawal submitted. Admin will process shortly.'], 201);
        } catch (Throwable $e) {
            $pdo->rollBack();
            json_response(['error' => 'Withdrawal failed.'], 500);
        }
    }

    json_response(['error' => 'Invalid wallet action.'], 400);
}

json_response(['error' => 'Method not allowed'], 405);
