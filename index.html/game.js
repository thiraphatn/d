const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let animationId;
let gameActive = false;
let globalCoins = parseInt(localStorage.getItem('cr_coins')) || 0;
let currentSelectedColor = 'yellow';

// ข้อมูลสถานะเกมรอบปัจจุบัน
let gameState = {
    score: 0,
    coins: 0,
    speed: 6,
    frame: 0,
    obstacles: [],
    spikes: [],
    items: []
};

let player;

// --- โครงสร้างคลาสคุกกี้ผู้เล่น ---
class CookiePlayer {
    constructor(color) {
        this.color = color;
        this.baseW = 50;
        this.baseH = 85;
        this.w = this.baseW;
        this.h = this.baseH;
        this.x = 120;
        this.y = 0;
        this.dy = 0;
        this.gravity = 0.65;
        this.jumpForce = -13.5;
        this.grounded = false;
        this.hp = 100;

        // ฟังก์ชันระบบป้องกัน (หมอบค้าง 1 วินาที)
        this.shieldStacks = 2;
        this.maxShields = 2;
        this.isShieldActive = false;
        this.shieldDuration = 0; // มิลลิวินาที
        this.shieldCooldownList = []; // เก็บเวลานับถอยหลังของแต่ละสแต็ก
        this.crouchTimer = 0; // ตัวนับเวลาเมื่อเริ่มหมอบ

        // ความสามารถเฉพาะตัวละคร
        this.hasRevived = false; // สำหรับสีฟ้าเดี่ยวๆ
        this.skillCooldown = 0; 
        this.skillDuration = 0;
        
        // ระบบสแต็กสำหรับคุกกี้สีม่วง (แดชได้ 2 ครั้ง)
        this.dashStacks = 2;
        this.dashCooldownList = [];
    }

    update(modifierSpeed) {
        // ปรับสมดุลขนาดโมเดลและแกนวายตามแอนิเมชันสกิล
        let groundLevel = canvas.height - 60;

        // คำนวณฟิสิกส์การตกแรงโน้มถ่วง
        this.y += this.dy;
        if (this.y + this.h < groundLevel) {
            this.dy += this.gravity;
            this.grounded = false;
        } else {
            this.dy = 0;
            this.grounded = true;
            this.y = groundLevel - this.h;
        }

        // --- เช็กการกด "หมอบ" ---
        if (GameControls.crouch && this.grounded && this.skillDuration <= 0) {
            this.h = this.baseH * 0.5; // ย่อตัวลงครึ่งหนึ่ง
            this.y = groundLevel - this.h;

            // จัดการเวลาการกดหมอบค้างเพื่อสร้างโล่ป้องกันอมตะ
            if (!this.isShieldActive && this.shieldStacks > 0) {
                this.crouchTimer += 1000 / 60; // อิงตาม 60 FPS โดนประมาณ
                if (this.crouchTimer >= 1000) { // ครบ 1 วินาที
                    this.activateShield();
                }
            }
        } else {
            this.h = (this.color === 'yellow' && this.skillDuration > 0) ? this.baseH * 1.6 : this.baseH;
            if (this.color === 'green' && this.skillDuration > 0) this.h = 110; // ขนาดกล่องยักษ์
            this.crouchTimer = 0;
        }

        // --- ทำงานคูลดาวน์โล่ป้องกัน ---
        if (this.shieldCooldownList.length > 0) {
            this.shieldCooldownList[0] -= 1000 / 60;
            if (this.shieldCooldownList[0] <= 0) {
                this.shieldCooldownList.shift();
                this.shieldStacks = Math.min(this.maxShields, this.shieldStacks + 1);
            }
        }

        // บล็อกตรวจสอบระยะเวลาอมตะของโล่
        if (this.isShieldActive) {
            this.shieldDuration -= 1000 / 60;
            if (this.shieldDuration <= 0) this.isShieldActive = false;
        }

        // --- เช็กกลไกสกิลเฉพาะตัวละคร ---
        this.handleCharacterSkills();

        // ลดพลังงานชีวิตของคุกกี้ทีละนิดตามระยะเวลา (สไตล์ต้นฉบับคุกกี้รัน)
        let hpDrain = 0.08;
        if (this.color === 'green' && this.skillDuration > 0) hpDrain = 0.02; // สีเขียวแปลงร่างแล้วพลังชีวิตลดช้าลงอย่างมาก
        this.hp -= hpDrain;
        if (this.hp <= 0) {
            this.triggerDeathLogic();
        }

        this.draw();
    }

    activateShield() {
        this.shieldStacks--;
        this.isShieldActive = true;
        this.shieldDuration = 5000; // อมตะ 5 วินาทีเด็ดขาด
        this.shieldCooldownList.push(15000); // ติดคูลดาวน์สแต็กนี้ 15 วินาที
        this.crouchTimer = 0;
    }

    handleCharacterSkills() {
        // ลดเวลาจำกัดของสกิลที่กำลังทำงานอยู่
        if (this.skillDuration > 0) {
            this.skillDuration -= 1000 / 60;
            if (this.skillDuration <= 0) {
                // หมดระยะเวลาสกิล: รีเซ็ตขนาดกลับเป็นปกติ
                this.w = this.baseW;
                this.h = this.baseH;
            }
        }

        // ลดเวลารอคูลดาวน์ทั่วไป
        if (this.skillCooldown > 0) {
            this.skillCooldown -= 1000 / 60;
        }

        // พิเศษสำหรับระบบสแต็กสกิลแดชของคุกกี้สีม่วง
        if (this.dashCooldownList.length > 0) {
            this.dashCooldownList[0] -= 1000 / 60;
            if (this.dashCooldownList[0] <= 0) {
                this.dashCooldownList.shift();
                this.dashStacks = Math.min(2, this.dashStacks + 1);
            }
        }

        // --- เงื่อนไขการกดใช้ปุ่มสกิล (ผ่านคีย์บอร์ดหรือทัชหน้าจอ) ---
        if (GameControls.skill) {
            GameControls.skill = false; // ป้องกันการกดค้างเบิ้ลสกิลรัวๆ

            // 1. สกิลคุกกี้สีเหลือง: พุ่งชน+ขยายร่างยักษ์+ความเร็วเพิ่ม
            if (this.color === 'yellow' && this.skillCooldown <= 0) {
                this.skillDuration = 3000; // นาน 3 วินาที
                this.skillCooldown = 8000; // คูลดาวน์ 8 วินาที
                this.w = this.baseW * 1.6;
                this.h = this.baseH * 1.6;
            }
            // 2. สกิลคุกกี้สีม่วง: แดชซิ่งหนีความเสียหาย (มี 2 สแต็ก คูลดาวน์ 3 วิ)
            else if (this.color === 'purple' && this.dashStacks > 0) {
                this.dashStacks--;
                this.skillDuration = 400; // ระยะเวลาอมตะขณะแดชสั้นๆ 0.4 วินาที
                this.dashCooldownList.push(3000);
                // เร่งพุ่งตัวชั่วคราวทางเทคนิค
                this.x += 100;
                setTimeout(() => { this.x = 120; }, 400);
            }
            // 3. สกิลคุกกี้สีเขียว: แปลงร่างเป็นกล่องสี่เหลี่ยมขนาดใหญ่
            else if (this.color === 'green' && this.skillCooldown <= 0) {
                this.skillDuration = 7000; // อยู่นาน 7 วินาที
                this.skillCooldown = 10000; // คูลดาวน์ 10 วินาที
                this.w = 110;
                this.h = 110;
            }
        }
    }

    triggerDeathLogic() {
        // ตรวจสอบเงื่อนไขฟื้นชีพตัวละครสีฟ้า
        if (this.color === 'cyan' && !this.hasRevived) {
            this.hasRevived = true;
            this.hp = 100; // รีเลือดเต็มหลอดทันที
            this.isShieldActive = true; 
            this.shieldDuration = 7000; // สกิลติดตัวมอบพลังไร้เทียมทานนาน 7 วินาที
            return;
        }
        // ถ้าเงื่อนไขไม่ตรงคือตายจริง จบรอบการเล่น
        endGame();
    }

    isInvulnerable() {
        // รีเทิร์นค่า true หากอยู่ในสถานะที่ห้ามรับดาเมจใดๆ ป้องกันสกิลบัคทับกัน
        return this.isShieldActive || 
               (this.color === 'yellow' && this.skillDuration > 0) || 
               (this.color === 'purple' && this.skillDuration > 0) ||
               (this.color === 'green' && this.skillDuration > 0);
    }

    draw() {
        ctx.fillStyle = this.color;
        
        if (this.color === 'green' && this.skillDuration > 0) {
            // ร่างกล่องสี่เหลี่ยมขนาดใหญ่
            ctx.fillStyle = "#2e7d32";
            ctx.fillRect(this.x, this.y, this.w, this.h);
            ctx.strokeStyle = "#ffeb3b";
            ctx.lineWidth = 4;
            ctx.strokeRect(this.x, this.y, this.w, this.h);
        } else {
            // ร่างคุกกี้สี่เหลี่ยมมนปกติ
            ctx.fillRect(this.x, this.y, this.w, this.h);
        }

        // วาดวงแหวนออร่าเอฟเฟกต์รอบตัวเมื่อไร้เทียมทานหรืออมตะอยู่
        if (this.isInvulnerable()) {
            ctx.strokeStyle = '#00ffff';
            if (this.color === 'yellow' && this.skillDuration > 0) ctx.strokeStyle = '#ff9800'; // สีส้มไฟลุก
            ctx.lineWidth = 5;
            ctx.strokeRect(this.x - 6, this.y - 6, this.w + 12, this.h + 12);
        }
    }
}

// --- คลาสวัตถุและอุปสรรคในสนาม ---
class Obstacle {
    constructor(speed) {
        this.w = Math.random() > 0.5 ? 40 : 65;
        this.h = Math.random() > 0.5 ? 50 : 90;
        this.x = canvas.width + 50;
        this.y = canvas.height - 60 - this.h;
    }
    update(speed) {
        this.x -= speed;
        ctx.fillStyle = '#d7ccc8';
        ctx.fillRect(this.x, this.y, this.w, this.h);
    }
}

class FallingSpike {
    constructor() {
        this.w = 30;
        this.h = 55;
        this.x = canvas.width + Math.floor(Math.random() * 200);
        this.y = -60;
        this.vy = 5 + Math.random() * 4; // ความเร็วในการร่วงหล่นลงมา
    }
    update(speed) {
        this.x -= speed;
        this.y += this.vy;

        // วาดหนามแหลมคมรูปสามเหลี่ยมทิ่มลงมาจากด้านบน
        ctx.fillStyle = '#cfd8dc';
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + this.w, this.y);
        ctx.lineTo(this.x + (this.w / 2), this.y + this.h);
        ctx.fill();
    }
}

class GameItem {
    constructor(type) {
        this.type = type; // 'coin', 'hp', 'refresh'
        this.w = 30;
        this.h = 30;
        this.x = canvas.width + 50;
        this.y = canvas.height - 100 - Math.floor(Math.random() * 120);
    }
    update(speed) {
        this.x -= speed;
        if (this.type === 'coin') {
            ctx.fillStyle = '#ffd54f';
            ctx.beginPath(); ctx.arc(this.x+15, this.y+15, 14, 0, Math.PI*2); ctx.fill();
        } else if (this.type === 'hp') {
            ctx.fillStyle = '#e91e63'; // ขวดเพิ่มเลือดสีชมพูแดงเข้ม
            ctx.fillRect(this.x, this.y, this.w, this.h);
        } else if (this.type === 'refresh') {
            ctx.fillStyle = '#00e5ff'; // ไอเทมรีเฟรชคูลดาวน์โล่
            ctx.beginPath();
            ctx.moveTo(this.x + 15, this.y);
            ctx.lineTo(this.x + 30, this.y + 30);
            ctx.lineTo(this.x, this.y + 30);
            ctx.fill();
        }
    }
}

// --- ฟังก์ชันช่วยเหลือและการชนกันวัตถุ ---
function checkCollision(rect1, rect2) {
    return (rect1.x < rect2.x + rect2.w &&
            rect1.x + rect1.w > rect2.x &&
            rect1.y < rect2.y + rect2.h &&
            rect1.y + rect1.h > rect2.y);
}

function updateGameUI() {
    document.getElementById('hp-bar').style.width = Math.max(0, player.hp) + '%';
    document.getElementById('ingame-score').innerText = Math.floor(gameState.score);
    document.getElementById('ingame-coins').innerText = gameState.coins;

    // แสดง Stack ของโล่ป้องกันจากการสไลด์หมอบค้างข้างๆ แถบเลือด
    const shieldBox = document.getElementById('shield-stacks-box');
    shieldBox.innerHTML = '';
    for (let i = 0; i < player.maxShields; i++) {
        const dot = document.createElement('div');
        dot.className = `shield-dot ${i < player.shieldStacks ? 'active' : ''}`;
        shieldBox.appendChild(dot);
    }

    // แถบคูลดาวน์โล่ป้องกัน
    const cdFill = document.getElementById('shield-cooldown-fill');
    if (player.shieldCooldownList.length > 0) {
        let ratio = ((15000 - player.shieldCooldownList[0]) / 15000) * 100;
        cdFill.style.width = ratio + '%';
    } else {
        cdFill.style.width = '0%';
    }

    // อัปเดตข้อมูลบนปุ่มสกิลไอคอนมือถือ
    const txtStack = document.getElementById('skill-stack-txt');
    if (player.color === 'purple') {
        txtStack.innerText = `คูลดาวน์ (Stack: ${player.dashStacks})`;
    } else if (player.skillCooldown > 0) {
        txtStack.innerText = `รอรี: ${Math.ceil(player.skillCooldown / 1000)}วิ`;
    } else {
        txtStack.innerText = `พร้อมใช้งาน`;
    }
}

// --- เกมลูปหลัก (Main Game Loop) ---
function gameLoop() {
    if (!gameActive) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // วาดฉากพื้นดินทางวิ่ง
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(0, canvas.height - 60, canvas.width, 60);

    // คำนวณหาค่าความเร็วทวีคูณขณะที่คุกกี้สีเหลืองพุ่งชนสกิลทำงาน
    let currentSpeed = gameState.speed;
    if (player.color === 'yellow' && player.skillDuration > 0) {
        currentSpeed *= 1.7; // บูสต์ความเร็วเพิ่มขึ้นอย่างรวดเร็ว
    }

    player.update(currentSpeed);

    // --- จัดการ Spawn สิ่งต่างๆ อัตโนมัติ ---
    gameState.frame++;
    if (gameState.frame % 100 === 0) gameState.obstacles.push(new Obstacle());
    if (gameState.frame % 140 === 0) gameState.spikes.push(new FallingSpike());
    if (gameState.frame % 45 === 0) {
        let rand = Math.random();
        // ปรับตามสั่ง: อัตราเกิดที่เพิ่มเลือด (hp) เพิ่มขึ้นอย่างมาก (สัดส่วน 40% จากไอเทมทั้งหมด)
        let itemType = 'coin';
        if (rand > 0.5 && rand < 0.9) itemType = 'hp';
        else if (rand >= 0.9) itemType = 'refresh';
        gameState.items.push(new GameItem(itemType));
    }

    // --- ตรวจสอบชนสิ่งกรีดขวางภาคพื้นดิน ---
    for (let i = gameState.obstacles.length - 1; i >= 0; i--) {
        let obs = gameState.obstacles[i];
        obs.update(currentSpeed);

        if (checkCollision(player, obs)) {
            if (player.isInvulnerable()) {
                // หากกำลังพุ่งชน ไร้เทียมทาน หรือร่างกล่องยักษ์ ให้ทำลายสิ่งกีดขวางได้ทันทีโดยไม่เจ็บตัว
                gameState.obstacles.splice(i, 1);
            } else {
                player.hp -= 22; // โดนดาเมจลบเลือด
                gameState.obstacles.splice(i, 1);
                if (player.hp <= 0) player.triggerDeathLogic();
            }
        } else if (obs.x < -100) {
            gameState.obstacles.splice(i, 1);
        }
    }

    // --- ตรวจสอบหนามร่วงจากท้องฟ้า ---
    for (let i = gameState.spikes.length - 1; i >= 0; i--) {
        let spike = gameState.spikes[i];
        spike.update(currentSpeed);

        if (checkCollision(player, spike)) {
            if (player.isInvulnerable()) {
                gameState.spikes.splice(i, 1);
            } else {
                player.hp -= 18;
                gameState.spikes.splice(i, 1);
                if (player.hp <= 0) player.triggerDeathLogic();
            }
        } else if (spike.y > canvas.height || spike.x < -50) {
            gameState.spikes.splice(i, 1);
        }
    }

    // --- ตรวจสอบเก็บไอเทมตามทางวิ่ง ---
    for (let i = gameState.items.length - 1; i >= 0; i--) {
        let it = gameState.items[i];
        it.update(currentSpeed);

        if (checkCollision(player, it)) {
            if (it.type === 'coin') {
                gameState.coins += 1;
            } else if (it.type === 'hp') {
                player.hp = Math.min(100, player.hp + 20); // ฟื้นฟูหลอดเลือด 20 หน่วย
            } else if (it.type === 'refresh') {
                // ไอเทมสีฟ้าเขียว: เก็บแล้วล้างรีคูลดาวน์ของโล่ป้องกันให้ทันที 1 สแต็ก!
                if (player.shieldCooldownList.length > 0) {
                    player.shieldCooldownList.shift();
                    player.shieldStacks = Math.min(player.maxShields, player.shieldStacks + 1);
                }
            }
            gameState.items.splice(i, 1);
        } else if (it.x < -50) {
            gameState.items.splice(i, 1);
        }
    }

    // ควบคุมระบบกระโดด (แตะพื้นแล้วสามารถกระโดดใหม่ได้)
    if (GameControls.jump && player.grounded) {
        player.dy = player.jumpForce;
        player.grounded = false;
    }

    // อัปเดตแต้มระยะทางและความเร่งตามเวลา
    gameState.score += 0.15;
    gameState.speed += 0.0008;

    updateGameUI();
    animationId = requestAnimationFrame(gameLoop);
}

// --- การจัดการเปลี่ยนสลับหน้าจอแอปพลิเคชัน ---
function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

document.getElementById('btn-register').addEventListener('click', () => {
    let name = document.getElementById('username-input').value.trim();
    if(name === "") name = "CookieRunRunner";
    document.getElementById('player-name').innerText = name;
    document.getElementById('total-coins').innerText = globalCoins;
    switchScreen('screen-main');
});

// ตรวจจับการเลือกตัวละครในหน้า Lobby
document.querySelectorAll('.char-card').forEach(card => {
    card.addEventListener('click', () => {
        document.querySelectorAll('.char-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        currentSelectedColor = card.getAttribute('data-color');
    });
});

document.getElementById('btn-start-game').addEventListener('click', () => {
    // ปรับขนาดแคนวาสให้เข้ากับหน้าจอเครื่องปัจจุบันอัตโนมัติก่อนเริ่มวิ่ง
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    // เริ่มต้นอินสแตนซ์สถานะใหม่
    gameState = { score: 0, coins: 0, speed: 6, frame: 0, obstacles: [], spikes: [], items: [] };
    player = new CookiePlayer(currentSelectedColor);
    gameActive = true;

    switchScreen('screen-game');
    gameLoop();
});

function endGame() {
    gameActive = false;
    cancelAnimationFrame(animationId);
    
    // โอนย้ายสะสมเงินไปหน้าหลักตอนจบเกมทันทีตามกฎบรีฟเรียบร้อย
    globalCoins += gameState.coins;
    localStorage.setItem('cr_coins', globalCoins);

    document.getElementById('final-score').innerText = Math.floor(gameState.score);
    document.getElementById('final-coins').innerText = gameState.coins;
    switchScreen('screen-gameover');
}

// ลิงก์ปุ่มกลับหน้าเมนูหลัก ไม่ยอมรับ Spacebar เพื่อเริ่มซ้ำ ป้องกันบั๊กกดข้ามหน้าผลลัพธ์
document.getElementById('btn-back-to-main').addEventListener('click', () => {
    document.getElementById('total-coins').innerText = globalCoins;
    switchScreen('screen-main');
});

// คอยเช็กขนาดหน้าจอปรับยืดหดออโต้เมื่อเครื่องหมุนจอแนวขวางขณะเล่น
window.addEventListener('resize', () => {
    if (gameActive) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
});