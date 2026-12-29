<?php
declare(strict_types=1);

require_once __DIR__ . '/../middleware.php';

$user = require_auth();
json_response(['user' => sanitize_user($user)]);
