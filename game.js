document.addEventListener('DOMContentLoaded', () => {

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 800;
    canvas.height = 400;

    const TILE_SIZE = 40;
    const levelWidth = canvas.width * 3; 

    // Camera with easing
    const camera = { x: 0, y: 0, ease: 0.12 };

    // Player
    const player = {
        x: 50,
        y: canvas.height - TILE_SIZE - 50,
        width: TILE_SIZE,
        height: TILE_SIZE,
        color: 'red',
        speed: 5,
        velocityX: 0,
        velocityY: 0,
        isJumping: false,
        jumpsRemaining: 2, // 支援二段跳（double jump）
        alive: true,
        deathAnimProgress: 0 // 0..1 during death animation
    };

    // Platforms (extended level)
    const platforms = [
        { x: 0, y: canvas.height - TILE_SIZE, width: canvas.width, height: TILE_SIZE, color: 'green' },
        { x: canvas.width + TILE_SIZE * 4, y: canvas.height - TILE_SIZE, width: canvas.width, height: TILE_SIZE, color: 'green' },
        { x: 150, y: canvas.height - TILE_SIZE * 3, width: TILE_SIZE * 4, height: TILE_SIZE, color: 'brown' },
        { x: 500, y: canvas.height - TILE_SIZE * 5, width: TILE_SIZE * 3, height: TILE_SIZE, color: 'brown' },
        { x: 900, y: canvas.height - TILE_SIZE * 4, width: TILE_SIZE * 5, height: TILE_SIZE, color: 'brown' },
        { x: 1300, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE * 2, height: TILE_SIZE, color: 'brown' },
        { x: 1600, y: canvas.height - TILE_SIZE * 6, width: TILE_SIZE * 4, height: TILE_SIZE, color: 'brown' }
    ];

    const GRAVITY = 0.8;
    const JUMP_POWER = -15;

    let score = 0;

    // Coins as round objects (with simple animation state)
    const coins = [
        { x: 200, y: canvas.height - TILE_SIZE * 4, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 250, y: canvas.height - TILE_SIZE * 4, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 550, y: canvas.height - TILE_SIZE * 6, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 600, y: canvas.height - TILE_SIZE * 6, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 1000, y: canvas.height - TILE_SIZE * 2, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 1400, y: canvas.height - TILE_SIZE * 3, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 1450, y: canvas.height - TILE_SIZE * 3, r: TILE_SIZE / 4, angle: 0, collected: false },
        { x: 1500, y: canvas.height - TILE_SIZE * 3, r: TILE_SIZE / 4, angle: 0, collected: false }
    ];

    // Goal
    const goal = {
        x: (canvas.width * 2) + (TILE_SIZE * 5),
        y: canvas.height - TILE_SIZE - (TILE_SIZE * 4),
        width: TILE_SIZE / 2,
        height: TILE_SIZE * 4,
        color: '#333'
    };

    // Enemies (patrol)
    const enemies = [
        { x: 400, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: 1 },
        { x: 1000, y: canvas.height - TILE_SIZE * 5, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: -1 },
        { x: 1700, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: 1 }
    ];

    const keys = { a: false, d: false, w: false };

    document.addEventListener('keydown', (e) => {
        if (e.key === 'a' || e.key === 'A') keys.a = true;
        if (e.key === 'd' || e.key === 'D') keys.d = true;
        if ((e.key === 'w' || e.key === 'W') && player.alive) {
            if (player.jumpsRemaining > 0) {
                player.velocityY = JUMP_POWER;
                player.isJumping = true;
                player.jumpsRemaining--;
            }
            keys.w = true;
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.key === 'a' || e.key === 'A') keys.a = false;
        if (e.key === 'd' || e.key === 'D') keys.d = false;
        if (e.key === 'w' || e.key === 'W') keys.w = false;
    });

    // Overlay UI
    const overlay = document.getElementById('overlay');
    const overlayMessage = document.getElementById('overlayMessage');
    const restartBtn = document.getElementById('restartBtn');
    restartBtn.addEventListener('click', () => {
        hideOverlay();
        reset();
    });

    function showOverlay(message) {
        overlayMessage.textContent = message;
        overlay.classList.remove('hidden');
    }
    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    // Helper rect-collision
    function rectsOverlap(a, b) {
        return a.x < b.x + b.width && a.x + a.width > b.x &&
               a.y < b.y + b.height && a.y + a.height > b.y;
    }

    // New: AABB for coins (since coin is circle, approximate with box)
    function coinOverlap(player, coin) {
        return player.x < coin.x + coin.r*2 &&
               player.x + player.width > coin.x &&
               player.y < coin.y + coin.r*2 &&
               player.y + player.height > coin.y;
    }

    function update() {
        if (!player.alive) {
            // Play death animation progress until reset
            player.deathAnimProgress += 0.04;
            // Stop further updates, wait for restart button
            return;
        }

        // Horizontal movement
        player.velocityX = 0;
        if (keys.a) player.velocityX = -player.speed;
        if (keys.d) player.velocityX = player.speed;

        // Gravity
        player.velocityY += GRAVITY;

        // Update X and horizontal collision
        player.x += player.velocityX;

        platforms.forEach(platform => {
            if (
                player.x < platform.x + platform.width &&
                player.x + player.width > platform.x &&
                player.y < platform.y + platform.height &&
                player.y + player.height > platform.y
            ) {
                if (player.velocityX > 0) {
                    player.x = platform.x - player.width;
                } else if (player.velocityX < 0) {
                    player.x = platform.x + platform.width;
                }
            }
        });

        // Update Y and vertical collision
        player.y += player.velocityY;
        let onGround = false;
        const wasFalling = player.velocityY > 0; // Check if player was falling before collision checks

        platforms.forEach(platform => {
            if (
                player.x < platform.x + platform.width &&
                player.x + player.width > platform.x &&
                player.y < platform.y + platform.height &&
                player.y + player.height > platform.y
            ) {
                if (player.velocityY > 0) {
                    player.y = platform.y - player.height;
                    player.velocityY = 0;
                    player.isJumping = false;
                    onGround = true;
                    player.jumpsRemaining = 2; // reset double jump
                } else if (player.velocityY < 0) {
                    player.y = platform.y + platform.height;
                    player.velocityY = 0;
                }
            }
        });

        // Check for landing on non-platform ground (only if player was falling)
        if (!onGround && wasFalling && player.y + player.height >= canvas.height - TILE_SIZE) {
            triggerDeath('Game Over! You landed on an unsafe area.');
        }

        // Camera: smooth follow with easing
        const targetCamX = player.x - (canvas.width / 2 - player.width / 2);
        camera.x += (targetCamX - camera.x) * camera.ease;
        // limit camera
        if (camera.x < 0) camera.x = 0;
        if (camera.x + canvas.width > levelWidth) camera.x = levelWidth - canvas.width;

        // Enemies: movement + patrol logic (reverse at platform edges)
        enemies.forEach((enemy, index) => {
            enemy.x += enemy.speed * enemy.direction;

            // Find platform enemy stands on
            const standingPlatform = platforms.find(p => {
                return enemy.y + enemy.height === p.y &&
                       enemy.x + enemy.width > p.x &&
                       enemy.x < p.x + p.width;
            });

            if (standingPlatform) {
                // If next step will fall off platform, reverse
                const nextXLeft = enemy.x + enemy.direction * enemy.speed;
                const willFallLeft = !(nextXLeft + enemy.width > standingPlatform.x && nextXLeft < standingPlatform.x + standingPlatform.width);
                if (willFallLeft) {
                    enemy.direction *= -1;
                }
            } else {
                // If not on platform (edge case), keep enemy on ground or reverse
                enemy.direction *= -1;
            }

            // Player-enemy collision
            if (
                player.x < enemy.x + enemy.width &&
                player.x + player.width > enemy.x &&
                player.y < enemy.y + enemy.height &&
                player.y + player.height > enemy.y
            ) {
                // stomp check: player falling and foot position above enemy head previous frame (approx)
                if (player.velocityY > 0 && (player.y + player.height - player.velocityY) <= enemy.y) {
                    enemies.splice(index, 1);
                    player.velocityY = JUMP_POWER / 2;
                    score += 10;
                } else {
                    // player dies -> start death animation
                    triggerDeath();
                }
            }
        });

        // Coins: animate and collect
        coins.forEach(coin => {
            coin.angle += 0.12;
            // vertical bobbing
            coin.yOffset = Math.sin(coin.angle * 2) * 6;
            if (!coin.collected && coinOverlap(player, { x: coin.x, y: coin.y + coin.yOffset, r: coin.r })) {
                coin.collected = true;
                score += 10;
            }
        });

        // Goal collision -> show win overlay
        if (
            player.x < goal.x + goal.width &&
            player.x + player.width > goal.x &&
            player.y < goal.y + goal.height &&
            player.y + player.height > goal.y
        ) {
            showOverlay('You Win! Final Score: ' + score);
            // pause game by marking player not alive (but different from death)
            player.alive = false;
        }

        // Death by falling into pit
        if (player.y > canvas.height + TILE_SIZE) {
            triggerDeath('Game Over! You fell into a pit.');
        }

        // Boundaries
        if (player.x < 0) player.x = 0;
        if (player.x + player.width > levelWidth) player.x = levelWidth - player.width;
        if (player.y < 0) player.y = 0;
        if (player.y + player.height > canvas.height) {
            player.y = canvas.height - player.height;
            player.velocityY = 0;
            player.isJumping = false;
            player.jumpsRemaining = 2;
        }
    }

    function triggerDeath(optionalMessage) {
        player.alive = false;
        player.deathAnimProgress = 0;
        if (optionalMessage) {
            showOverlay(optionalMessage);
        } else {
            showOverlay('Game Over');
        }
    }

    function reset() {
        // reset player, coins, enemies (simple reset)
        player.x = 50;
        player.y = canvas.height - TILE_SIZE - 50;
        player.velocityX = 0;
        player.velocityY = 0;
        player.isJumping = false;
        player.jumpsRemaining = 2;
        player.alive = true;
        player.deathAnimProgress = 0;
        camera.x = 0;
        score = 0;
        coins.forEach(c => { c.collected = false; c.angle = 0; });
        // reset enemies to initial positions (simple reset by reinstating original array)
        enemies.length = 0;
        enemies.push(
            { x: 400, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: 1 },
            { x: 1000, y: canvas.height - TILE_SIZE * 5, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: -1 },
            { x: 1700, y: canvas.height - TILE_SIZE * 2, width: TILE_SIZE, height: TILE_SIZE, color: 'purple', speed: 2, direction: 1 }
        );
        hideOverlay();
    }

    function drawBackground() {
        // sky already via canvas background color; draw simple hills & clouds
        const hillColors = ['#7ecb7e','#6bbf6b'];
        // hills (based on camera)
        for (let i = -1; i < 5; i++) {
            const hx = i * 350 - (camera.x * 0.3 % 350);
            ctx.beginPath();
            ctx.ellipse(hx + 150, canvas.height - 80, 220, 80, 0, 0, Math.PI * 2);
            ctx.fillStyle = hillColors[i % hillColors.length];
            ctx.fill();
        }

        // clouds
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let i = 0; i < 4; i++) {
            const cx = (i * 250 + 120) + (camera.x * 0.2 % 400);
            ctx.beginPath();
            ctx.ellipse(cx, 80, 40, 24, 0, 0, Math.PI * 2);
            ctx.ellipse(cx + 30, 80, 32, 20, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function draw() {
        // clear
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // draw background (parallax-ish)
        drawBackground();

        // save and apply camera translation
        ctx.save();
        ctx.translate(-camera.x, 0);

        // draw platforms
        platforms.forEach(platform => {
            ctx.fillStyle = platform.color;
            ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
            // border
            ctx.strokeStyle = '#513a22';
            ctx.strokeRect(platform.x + 1, platform.y + 1, platform.width - 2, platform.height - 2);
        });

        // draw goal
        ctx.fillStyle = goal.color;
        ctx.fillRect(goal.x, goal.y, goal.width, goal.height);

        // draw coins (with bobbing & rotation)
        coins.forEach(coin => {
            if (!coin.collected) {
                const cx = coin.x + coin.r;
                const cy = coin.y + coin.r + (coin.yOffset || 0);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(coin.angle);
                // draw coin as ring
                ctx.beginPath();
                ctx.arc(0, 0, coin.r, 0, Math.PI * 2);
                ctx.fillStyle = 'gold';
                ctx.fill();
                ctx.beginPath();
                ctx.arc(0, 0, coin.r * 0.5, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255,255,255,0.2)';
                ctx.fill();
                ctx.restore();
            }
        });

        // draw enemies
        enemies.forEach(enemy => {
            ctx.fillStyle = enemy.color;
            ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
        });

        // draw player (with death scale if dying)
        ctx.save();
        const px = player.x;
        const py = player.y;
        if (!player.alive && player.deathAnimProgress > 0) {
            // scale down
            const s = Math.max(0.01, 1 - player.deathAnimProgress);
            ctx.translate(px + player.width/2, py + player.height/2);
            ctx.scale(s, s);
            ctx.translate(-(px + player.width/2), -(py + player.height/2));
        }
        ctx.fillStyle = player.color;
        ctx.fillRect(player.x, player.y, player.width, player.height);
        // simple eyes
        ctx.fillStyle = '#222';
        ctx.fillRect(player.x + 6, player.y + 8, 4, 4);
        ctx.fillRect(player.x + 18, player.y + 8, 4, 4);
        ctx.restore();

        // restore camera
        ctx.restore();

        // UI: score
        ctx.fillStyle = 'black';
        ctx.font = '24px Arial';
        ctx.fillText('Score: ' + score, 20, 30);
    }

    function gameLoop() {
        update();
        draw();
        requestAnimationFrame(gameLoop);
    }

    // start
    gameLoop();
});