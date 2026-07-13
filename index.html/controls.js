// ออบเจกต์เก็บสถานะปุ่มกดส่วนกลางของเกม
const GameControls = {
    jump: false,
    crouch: false,
    skill: false,
    isMobile: false,

    init() {
        // ตรวจสอบ Device ประเภทพกพาเพื่อเปิดปุ่ม Virtual On-screen 
        this.isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) 
                        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // ครอบคลุม iPadOS ใหม่

        if (this.isMobile) {
            document.getElementById('mobile-controls').style.display = 'flex';
            this.setupMobileEvents();
        }
        this.setupKeyboardEvents();
    },

    setupKeyboardEvents() {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space' || e.code === 'ArrowUp') {
                this.jump = true;
            }
            if (e.code === 'ArrowDown') {
                this.crouch = true;
            }
            if (e.code === 'KeyX' || e.code === 'ShiftLeft') {
                this.skill = true;
            }
        });

        window.addEventListener('keyup', (e) => {
            if (e.code === 'Space' || e.code === 'ArrowUp') this.jump = false;
            if (e.code === 'ArrowDown') this.crouch = false;
            if (e.code === 'KeyX' || e.code === 'ShiftLeft') this.skill = false;
        });
    },

    setupMobileEvents() {
        const btnJump = document.getElementById('touch-jump');
        const btnCrouch = document.getElementById('touch-crouch');
        const btnSkill = document.getElementById('touch-skill');

        // สัมผัสปุ่มกระโดด
        btnJump.addEventListener('touchstart', (e) => { e.preventDefault(); this.jump = true; });
        btnJump.addEventListener('touchend', (e) => { e.preventDefault(); this.jump = false; });

        // สัมผัสปุ่มหมอบ / หมอบค้าง
        btnCrouch.addEventListener('touchstart', (e) => { e.preventDefault(); this.crouch = true; });
        btnCrouch.addEventListener('touchend', (e) => { e.preventDefault(); this.crouch = false; });

        // สัมผัสปุ่มสกิลพิเศษ
        btnSkill.addEventListener('touchstart', (e) => { e.preventDefault(); this.skill = true; });
        btnSkill.addEventListener('touchend', (e) => { e.preventDefault(); this.skill = false; });
    }
};

GameControls.init();