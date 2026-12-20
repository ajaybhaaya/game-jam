/**
 * GAME JAM 2026 • SCROLL ANIMATION & INTERACTIVE CONTROLLER
 * Brought to you by GameSmith Club | Geethanjali College of Engineering & Technology
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- CONFIGURATION ---
  const TOTAL_FRAMES = 300;
  const FRAME_PATH_PREFIX = 'frames/ezgif-frame-';
  const FRAME_PATH_SUFFIX = '.jpg';
  const EVENT_TARGET_DATE = new Date('2026-10-13T09:00:00+05:30'); // October 13, 2026 9:00 AM IST

  // --- DOM ELEMENTS ---
  const canvas = document.getElementById('animationCanvas');
  const ctx = canvas.getContext('2d');
  const heroTrack = document.getElementById('heroTrack');
  const preloader = document.getElementById('preloaderOverlay');
  const progressBar = document.getElementById('loaderProgressBar');
  const percentText = document.getElementById('loaderPercentText');
  const frameCounterText = document.getElementById('loaderFrameCount');
  
  // HUD & Telemetry
  const hudFrameNum = document.getElementById('hudFrameNum');
  const hudProgressPercent = document.getElementById('hudProgressPercent');
  const checkpointChips = document.querySelectorAll('.checkpoint-chip');
  const btnToggleAutoplay = document.getElementById('btnToggleAutoplay');

  // Story Phase Cards
  const phaseCards = {
    p1: document.getElementById('phase1Card'),
    p2: document.getElementById('phase2Card'),
    p3: document.getElementById('phase3Card'),
    p4: document.getElementById('phase4Card')
  };

  // Sound Toggle
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  let soundEnabled = false;
  let audioCtx = null;

  // Frame Cache
  const frameImages = new Array(TOTAL_FRAMES + 1);
  let loadedFramesCount = 0;
  let isReadyToInteract = false;

  // Animation State
  let targetFrame = 1;
  let currentRenderedFrame = 1;
  let isAutoplaying = false;
  let autoplayInterval = null;

  // --- AUDIO SYNTHESIS (8-Bit Retro Chime) ---
  function initAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  function playTickSound(frequency = 440, type = 'sine', duration = 0.05) {
    if (!soundEnabled || !audioCtx) return;
    try {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      // Audio fallback silent
    }
  }

  soundToggleBtn.addEventListener('click', () => {
    initAudio();
    soundEnabled = !soundEnabled;
    soundToggleBtn.classList.toggle('active', soundEnabled);
    soundToggleBtn.querySelector('.sound-status').textContent = soundEnabled ? 'Audio: ON' : 'Audio: OFF';
    if (soundEnabled) {
      playTickSound(587, 'triangle', 0.1);
      showToast('🔊 Retro sound effects enabled!');
    } else {
      showToast('🔇 Audio muted.');
    }
  });

  // --- IMAGE PRELOADER ---
  function formatFrameNumber(index) {
    return String(index).padStart(3, '0');
  }

  function loadSingleImage(index) {
    return new Promise((resolve) => {
      if (frameImages[index]) {
        resolve(frameImages[index]);
        return;
      }
      const img = new Image();
      img.src = `${FRAME_PATH_PREFIX}${formatFrameNumber(index)}${FRAME_PATH_SUFFIX}`;
      img.onload = () => {
        frameImages[index] = img;
        loadedFramesCount++;
        updatePreloaderProgress();
        resolve(img);
      };
      img.onerror = () => {
        // Fallback to frame 1 if load fails
        frameImages[index] = frameImages[1] || null;
        loadedFramesCount++;
        updatePreloaderProgress();
        resolve(null);
      };
    });
  }

  function updatePreloaderProgress() {
    const percent = Math.floor((loadedFramesCount / TOTAL_FRAMES) * 100);
    progressBar.style.width = `${percent}%`;
    percentText.textContent = `${percent}%`;
    frameCounterText.textContent = `${loadedFramesCount} / ${TOTAL_FRAMES}`;

    // Render frame 1 immediately as soon as it arrives
    if (loadedFramesCount === 1 && frameImages[1]) {
      drawFrameToCanvas(1);
    }

    // Dismiss preloader once priority frames or first 20% loaded
    if (loadedFramesCount >= 30 && !isReadyToInteract) {
      isReadyToInteract = true;
      setTimeout(() => {
        preloader.classList.add('hidden');
        drawFrameToCanvas(1);
      }, 400);
    }
  }

  async function preloadAllFrames() {
    // 1. Immediately load Frame 1 and Frame 300 (anchor frames)
    await loadSingleImage(1);
    drawFrameToCanvas(1);
    loadSingleImage(300);

    // 2. Load keyframes every 5th frame for instantaneous scrubbing response
    const keyframes = [];
    for (let i = 5; i <= TOTAL_FRAMES; i += 5) {
      keyframes.push(i);
    }
    await Promise.all(keyframes.map(loadSingleImage));

    // 3. Preload all remaining frames in parallel chunks
    const remaining = [];
    for (let i = 2; i <= TOTAL_FRAMES; i++) {
      if (!frameImages[i]) {
        remaining.push(i);
      }
    }

    // Batch load remaining in chunks of 20
    const chunkSize = 20;
    for (let i = 0; i < remaining.length; i += chunkSize) {
      const chunk = remaining.slice(i, i + chunkSize);
      await Promise.all(chunk.map(loadSingleImage));
    }

    // Full preloader fade if not already hidden
    preloader.classList.add('hidden');
  }

  // --- CANVAS RESIZING & HIGH DPI RENDERING ---
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    // Set internal resolution
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    // Reset scaling
    ctx.resetTransform?.();
    ctx.scale(dpr, dpr);

    // Re-draw current frame
    drawFrameToCanvas(Math.round(currentRenderedFrame));
  }

  window.addEventListener('resize', debounce(resizeCanvas, 100));

  function drawFrameToCanvas(frameIndex) {
    const idx = Math.min(TOTAL_FRAMES, Math.max(1, Math.round(frameIndex)));
    let img = frameImages[idx];

    // Fallback: If current frame hasn't loaded yet, search closest loaded frame
    if (!img) {
      for (let offset = 1; offset < 30; offset++) {
        if (frameImages[idx - offset]) {
          img = frameImages[idx - offset];
          break;
        }
        if (frameImages[idx + offset]) {
          img = frameImages[idx + offset];
          break;
        }
      }
    }

    if (!img || !img.complete || img.naturalWidth === 0) return;

    const canvasWidth = canvas.getBoundingClientRect().width;
    const canvasHeight = canvas.getBoundingClientRect().height;

    // Clear canvas
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    // Calculate aspect ratio contain fit
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const canvasAspect = canvasWidth / canvasHeight;

    let drawW, drawH, drawX, drawY;

    if (canvasAspect > imgAspect) {
      // Screen is wider than image
      drawH = canvasHeight;
      drawW = canvasHeight * imgAspect;
      drawX = (canvasWidth - drawW) / 2;
      drawY = 0;
    } else {
      // Screen is taller than image
      drawW = canvasWidth;
      drawH = canvasWidth / imgAspect;
      drawX = 0;
      drawY = (canvasHeight - drawH) / 2;
    }

    // Draw frame centered
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  // --- SCROLL PROGRESS & ANIMATION LOOP ---
  let lastAnnouncedMilestone = -1;

  function calculateScrollFrame() {
    if (!heroTrack) return 1;
    const trackRect = heroTrack.getBoundingClientRect();
    const trackTop = trackRect.top;
    const trackHeight = trackRect.height;
    const viewportHeight = window.innerHeight;

    const scrollableDistance = trackHeight - viewportHeight;
    if (scrollableDistance <= 0) return 1;

    // Calculate progress between 0 and 1
    const scrolled = -trackTop;
    const progress = Math.min(1, Math.max(0, scrolled / scrollableDistance));

    return {
      progress: progress,
      frame: Math.round(progress * (TOTAL_FRAMES - 1)) + 1
    };
  }

  function updateStoryPhaseCards(progress) {
    // Phase 1: 0% - 22% (Intro)
    phaseCards.p1?.classList.toggle('visible', progress >= 0.02 && progress < 0.24);
    
    // Phase 2: 24% - 50% (Controller Entry)
    phaseCards.p2?.classList.toggle('visible', progress >= 0.25 && progress < 0.52);

    // Phase 3: 52% - 80% (Wheel & 6 Pillars)
    phaseCards.p3?.classList.toggle('visible', progress >= 0.53 && progress < 0.82);

    // Phase 4: 82% - 100% (Grand Reveal: Date & Geethanjali College)
    phaseCards.p4?.classList.toggle('visible', progress >= 0.83);

    // Sound effect on milestone crossings
    const milestoneTier = Math.floor(progress * 4);
    if (milestoneTier !== lastAnnouncedMilestone) {
      lastAnnouncedMilestone = milestoneTier;
      playTickSound(300 + milestoneTier * 120, 'triangle', 0.08);
    }
  }

  function updateTelemetry(progress, frame) {
    if (hudFrameNum) hudFrameNum.textContent = String(frame).padStart(3, '0');
    if (hudProgressPercent) hudProgressPercent.textContent = `${Math.round(progress * 100)}%`;

    // Highlight checkpoint chips
    let activeTag = 'intro';
    if (frame >= 70 && frame < 140) activeTag = 'awaken';
    else if (frame >= 140 && frame < 240) activeTag = 'pillars';
    else if (frame >= 240) activeTag = 'finale';

    checkpointChips.forEach(chip => {
      chip.classList.toggle('active', chip.dataset.checkpoint === activeTag);
    });
  }

  // Smooth RAF Render Loop
  let lastDrawnIndex = 1;
  function renderLoop() {
    if (!isAutoplaying) {
      const { progress, frame } = calculateScrollFrame();
      targetFrame = frame;

      // Smooth lerp towards target frame
      const diff = targetFrame - currentRenderedFrame;
      if (Math.abs(diff) > 0.01) {
        currentRenderedFrame += diff * 0.3; // responsive lerp
      } else {
        currentRenderedFrame = targetFrame;
      }

      const frameToDraw = Math.round(currentRenderedFrame);
      if (frameToDraw !== lastDrawnIndex) {
        drawFrameToCanvas(frameToDraw);
        lastDrawnIndex = frameToDraw;
      }

      updateStoryPhaseCards(progress);
      updateTelemetry(progress, frameToDraw);
    }

    requestAnimationFrame(renderLoop);
  }

  // --- CHECKPOINT JUMPS & AUTOPLAY ---
  checkpointChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const targetFrameNum = parseInt(chip.dataset.frame, 10);
      jumpToFrame(targetFrameNum);
      playTickSound(520, 'sine', 0.06);
    });
  });

  function jumpToFrame(frameNum) {
    if (!heroTrack) return;
    const progress = (frameNum - 1) / (TOTAL_FRAMES - 1);
    const trackRect = heroTrack.getBoundingClientRect();
    const currentScrollY = window.scrollY;
    const trackAbsoluteTop = currentScrollY + trackRect.top;
    const scrollableDistance = trackRect.height - window.innerHeight;

    const targetScrollY = trackAbsoluteTop + (progress * scrollableDistance);
    window.scrollTo({
      top: targetScrollY,
      behavior: 'smooth'
    });
  }

  // Autoplay Demo Button
  btnToggleAutoplay?.addEventListener('click', () => {
    isAutoplaying = !isAutoplaying;
    btnToggleAutoplay.innerHTML = isAutoplaying ? '❚❚' : '▶';
    btnToggleAutoplay.setAttribute('aria-label', isAutoplaying ? 'Pause Demo' : 'Play Demo');

    if (isAutoplaying) {
      showToast('▶ Auto-playing animation sequence...');
      let autoFrame = Math.round(currentRenderedFrame);
      autoplayInterval = setInterval(() => {
        autoFrame++;
        if (autoFrame > TOTAL_FRAMES) autoFrame = 1;
        currentRenderedFrame = autoFrame;
        drawFrameToCanvas(autoFrame);
        updateTelemetry(autoFrame / TOTAL_FRAMES, autoFrame);
        updateStoryPhaseCards(autoFrame / TOTAL_FRAMES);
      }, 35); // ~30 fps auto scrub
    } else {
      clearInterval(autoplayInterval);
      showToast('⏸ Auto-play paused');
    }
  });

  // --- NAVBAR SCROLL EFFECT ---
  const navbar = document.querySelector('.navbar');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      navbar?.classList.add('scrolled');
    } else {
      navbar?.classList.remove('scrolled');
    }
  }, { passive: true });

  // --- LIVE EVENT COUNTDOWN TIMER (OCTOBER 13, 2026) ---
  function updateCountdown() {
    const now = new Date();
    const distance = EVENT_TARGET_DATE - now;

    const daysEl = document.getElementById('countDays');
    const hoursEl = document.getElementById('countHours');
    const minsEl = document.getElementById('countMins');
    const secsEl = document.getElementById('countSecs');

    if (distance <= 0) {
      if (daysEl) daysEl.textContent = '00';
      if (hoursEl) hoursEl.textContent = '00';
      if (minsEl) minsEl.textContent = '00';
      if (secsEl) secsEl.textContent = '00';
      return;
    }

    const days = Math.floor(distance / (1000 * 60 * 60 * 24));
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);

    if (daysEl) daysEl.textContent = String(days).padStart(2, '0');
    if (hoursEl) hoursEl.textContent = String(hours).padStart(2, '0');
    if (minsEl) minsEl.textContent = String(minutes).padStart(2, '0');
    if (secsEl) secsEl.textContent = String(seconds).padStart(2, '0');
  }

  setInterval(updateCountdown, 1000);
  updateCountdown();

  // --- DEDICATED QR CODE MANAGEMENT (USER REQUIREMENT) ---
  const qrSlot = document.getElementById('qrFrameSlot');
  const qrFileInput = document.getElementById('qrFileInput');
  const btnUploadQr = document.getElementById('btnUploadQr');
  const btnResetQr = document.getElementById('btnResetQr');
  const insertedQrImage = document.getElementById('insertedQrImage');
  const qrPlaceholderContent = document.getElementById('qrPlaceholderContent');

  if (qrSlot && qrFileInput) {
    // Click on slot opens file selector
    qrSlot.addEventListener('click', () => {
      qrFileInput.click();
    });

    btnUploadQr?.addEventListener('click', (e) => {
      e.stopPropagation();
      qrFileInput.click();
    });

    qrFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        displayUploadedQr(file);
      }
    });

    // Drag and Drop QR code image directly onto slot
    qrSlot.addEventListener('dragover', (e) => {
      e.preventDefault();
      qrSlot.style.borderColor = 'var(--color-gold-accent)';
      qrSlot.style.transform = 'scale(1.03)';
    });

    qrSlot.addEventListener('dragleave', () => {
      qrSlot.style.borderColor = '';
      qrSlot.style.transform = '';
    });

    qrSlot.addEventListener('drop', (e) => {
      e.preventDefault();
      qrSlot.style.borderColor = '';
      qrSlot.style.transform = '';
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) {
        displayUploadedQr(file);
      } else {
        showToast('⚠️ Please drop a valid image file (PNG/JPG/SVG).');
      }
    });

    function displayUploadedQr(file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        insertedQrImage.src = event.target.result;
        insertedQrImage.style.display = 'block';
        qrPlaceholderContent.style.display = 'none';
        if (btnResetQr) btnResetQr.style.display = 'inline-block';
        showToast('✅ QR Code inserted into event badge successfully!');
        playTickSound(650, 'sine', 0.1);
      };
      reader.readAsDataURL(file);
    }

    btnResetQr?.addEventListener('click', (e) => {
      e.stopPropagation();
      insertedQrImage.src = '';
      insertedQrImage.style.display = 'none';
      qrPlaceholderContent.style.display = 'flex';
      btnResetQr.style.display = 'none';
      qrFileInput.value = '';
      showToast('QR Code reset to customizable placeholder slot.');
    });
  }

  // --- REGISTRATION MODAL CONTROLLER ---
  const modalOverlay = document.getElementById('registrationModal');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const registerTriggers = document.querySelectorAll('.open-register-modal');
  const registrationForm = document.getElementById('registrationForm');

  function openRegisterModal() {
    modalOverlay?.classList.add('active');
    document.body.style.overflow = 'hidden';
    playTickSound(440, 'triangle', 0.08);
  }

  function closeRegisterModal() {
    modalOverlay?.classList.remove('active');
    document.body.style.overflow = '';
  }

  registerTriggers.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      openRegisterModal();
    });
  });

  btnCloseModal?.addEventListener('click', closeRegisterModal);

  modalOverlay?.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
      closeRegisterModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOverlay?.classList.contains('active')) {
      closeRegisterModal();
    }
  });

  registrationForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const teamName = document.getElementById('regTeamName').value || 'Contender';
    closeRegisterModal();
    registrationForm.reset();
    showToast(`🎉 Registration Confirmed! Welcome aboard, Team "${teamName}"! See you at Geethanjali College!`);
    playTickSound(700, 'sine', 0.2);
  });

  // --- TOAST NOTIFICATIONS ---
  const toastNotice = document.getElementById('toastNotice');
  let toastTimeout = null;

  function showToast(message) {
    if (!toastNotice) return;
    toastNotice.querySelector('.toast-text').textContent = message;
    toastNotice.classList.add('visible');

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastNotice.classList.remove('visible');
    }, 4000);
  }

  // --- UTILITY: DEBOUNCE ---
  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  // --- INITIALIZE EVERYTHING ---
  resizeCanvas();
  preloadAllFrames();
  requestAnimationFrame(renderLoop);
});
